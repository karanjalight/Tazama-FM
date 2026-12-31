/**
 * Passengers on a vehicle and the playlist they share. Called from the public
 * pairing page, so callers must resolve the passenger's identity first.
 * SERVER ONLY.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { FEATURED_GENRES } from "@/lib/genres";
import { rideDate, routeLabel } from "@/lib/transport/fleet-rules";
import {
  MAX_PASSENGER_GENRES,
  ON_BOARD_WINDOW_MS,
  blendSharedMix,
  sameGenres,
  type SharedMix,
} from "@/lib/transport/shared-playlist";
import { buildSuggestions } from "@/lib/rooms/suggestions";
import { asRoomTrack } from "@/lib/pair/room-track";
import type { RoomTrack } from "@/lib/rooms/types";
import type { PairVehicle, TransportRoute } from "@/lib/transport/types";

/** Passengers choose from the featured catalogue only: every genre outside the
 * cache costs a YouTube search, and this list is open to the public. */
export const PASSENGER_GENRES = FEATURED_GENRES.map((g) => ({ value: g.value, label: g.label }));
const ALLOWED = new Set(PASSENGER_GENRES.map((g) => g.value));

/** Songs lined up at a time. Short, so new passengers are heard soon. */
export const VEHICLE_REFILL = 6;

export async function getPairVehicle(admin: SupabaseClient, branchId: string): Promise<PairVehicle | null> {
  // An error (business-transport.sql not applied) reads as "not a vehicle".
  const { data } = await admin
    .from("transport_vehicles")
    .select("plate, transport_routes(id, code, origin, destination)")
    .eq("branch_id", branchId)
    .maybeSingle();
  if (!data) return null;
  const joined = data.transport_routes as unknown as TransportRoute | TransportRoute[] | null;
  const route = Array.isArray(joined) ? joined[0] : joined;
  return { branchId, plate: data.plate as string, route: route ? routeLabel(route) : null };
}

interface RideRow {
  actor_id: string;
  genres: string[] | null;
}

async function ridersOnBoard(admin: SupabaseClient, branchId: string): Promise<Map<string, string[]>> {
  const { data } = await admin
    .from("vehicle_rides")
    .select("actor_id, genres")
    .eq("branch_id", branchId)
    .gte("last_seen_at", new Date(Date.now() - ON_BOARD_WINDOW_MS).toISOString())
    .order("last_seen_at", { ascending: false });
  const riders = new Map<string, string[]>();
  // Newest first. A ride across midnight has a second, still-empty row, so
  // picks made before midnight carry over.
  for (const row of (data ?? []) as RideRow[]) {
    if (!riders.get(row.actor_id)?.length) riders.set(row.actor_id, row.genres ?? []);
  }
  return riders;
}

/** The passenger's phone checked in: keep them on board. Leaves their picks alone. */
export async function touchRide(admin: SupabaseClient, branchId: string, actorId: string): Promise<void> {
  const now = new Date();
  await admin.from("vehicle_rides").upsert(
    { branch_id: branchId, actor_id: actorId, ride_date: rideDate(now), last_seen_at: now.toISOString() },
    { onConflict: "branch_id,actor_id,ride_date" },
  );
}

export async function getMyGenres(admin: SupabaseClient, branchId: string, actorId: string): Promise<string[]> {
  return (await ridersOnBoard(admin, branchId)).get(actorId) ?? [];
}

/** Save what a passenger wants to hear, then re-plan the songs not yet played. */
export async function saveRideGenres(
  admin: SupabaseClient,
  input: { branchId: string; roomId: string; actorId: string; genres: string[] },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const genres = [...new Set(input.genres)];
  if (genres.length > MAX_PASSENGER_GENRES || genres.some((g) => !ALLOWED.has(g))) {
    return { ok: false, error: `Pick up to ${MAX_PASSENGER_GENRES} genres.` };
  }
  const before = (await ridersOnBoard(admin, input.branchId)).get(input.actorId) ?? [];
  await touchRide(admin, input.branchId, input.actorId);
  const { error } = await admin
    .from("vehicle_rides")
    .update({ genres })
    .eq("branch_id", input.branchId)
    .eq("actor_id", input.actorId)
    .eq("ride_date", rideDate(new Date()));
  if (error) return { ok: false, error: "Couldn't save your picks. Try again." };

  // Only songs Tazama lined up itself (no added_by): requests always stay.
  if (!sameGenres(before, genres)) {
    await admin.from("room_queue").delete().eq("room_id", input.roomId).eq("played", false).is("added_by", null);
  }
  return { ok: true };
}

/** The mix a vehicle should play now, or null when this room isn't a vehicle's. */
export async function getVehicleMix(admin: SupabaseClient, roomId: string, houseGenres: string[]): Promise<SharedMix | null> {
  const { data: branch } = await admin
    .from("branches")
    .select("id, transport_vehicles(branch_id)")
    .eq("room_id", roomId)
    .maybeSingle();
  const joined = branch?.transport_vehicles as unknown as { branch_id: string } | { branch_id: string }[] | null | undefined;
  if (!branch || !joined || (Array.isArray(joined) && !joined.length)) return null;
  const riders = await ridersOnBoard(admin, branch.id as string);
  return blendSharedMix(houseGenres, [...riders.values()]);
}

const RECOMMENDED_COUNT = 12;
const RECENT_COUNT = 30;

/** Songs for a passenger to suggest: from their own genres, or the mix on
 * board when they haven't picked any. Leaves out what has just played. */
export async function recommendForPassenger(
  admin: SupabaseClient,
  input: { branchId: string; roomId: string; actorId: string | null },
): Promise<RoomTrack[]> {
  const [riders, { data: room }, { data: recent }, { data: playback }] = await Promise.all([
    ridersOnBoard(admin, input.branchId),
    admin.from("rooms").select("genres").eq("id", input.roomId).maybeSingle(),
    admin
      .from("room_queue")
      .select("track")
      .eq("room_id", input.roomId)
      .eq("played", true)
      .order("created_at", { ascending: false })
      .limit(RECENT_COUNT),
    admin.from("room_playback").select("track").eq("room_id", input.roomId).maybeSingle(),
  ]);
  const mine = (input.actorId && riders.get(input.actorId)) || [];
  const mix = blendSharedMix((room?.genres as string[] | null) ?? [], [...riders.values()]);
  const genres = mine.length ? mine : mix.genres;
  return buildSuggestions({
    // A vehicle with no genres of its own and nobody's picks still gets songs.
    roomGenres: genres.length ? genres : PASSENGER_GENRES.slice(0, MAX_PASSENGER_GENRES).map((g) => g.value),
    participantGenres: mine.length ? [] : mix.weighted,
    exclude: [...(recent ?? []), ...(playback ? [playback] : [])]
      .map((row) => asRoomTrack(row.track)?.youtubeId)
      .filter((id): id is string => !!id),
    limit: RECOMMENDED_COUNT,
    anchorShare: 1,
  });
}
