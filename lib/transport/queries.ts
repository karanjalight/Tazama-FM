/**
 * Fleet reads for the sacco dashboard. Service-role client, always scoped to
 * the viewer's own business and, for managers, their assigned vehicles.
 * SERVER ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getBranchCardSummaries, getBranchByIdOrSlug } from "@/lib/business/queries";
import { canActOnBranch } from "@/lib/business/viewer";
import { rideDate } from "@/lib/transport/fleet-rules";
import { ON_BOARD_WINDOW_MS } from "@/lib/transport/shared-playlist";
import type { Branch, BusinessViewer } from "@/lib/business/types";
import type { FleetVehicle, PassengerStats, TransportRoute, Vehicle } from "@/lib/transport/types";

const DAY_MS = 24 * 60 * 60 * 1000;
export const TRANSPORT_SCHEMA_HINT = "Run supabase/business-transport.sql in the Supabase SQL editor to enable this.";

interface VehicleRow {
  branch_id: string;
  plate: string;
  vehicle_type: string;
  seats: number;
  transport_routes: TransportRoute | TransportRoute[] | null;
}

const VEHICLE_COLUMNS = "branch_id, plate, vehicle_type, seats, transport_routes(id, code, origin, destination)";

function toVehicle(row: VehicleRow, branch: Branch): Vehicle {
  const route = Array.isArray(row.transport_routes) ? (row.transport_routes[0] ?? null) : row.transport_routes;
  return {
    branchId: branch.id,
    slug: branch.slug,
    name: branch.name,
    plate: row.plate,
    vehicleType: row.vehicle_type,
    seats: row.seats,
    route,
  };
}

/** Whether business-transport.sql has been applied. */
export async function isTransportSchemaReady(): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const { error } = await admin.from("transport_vehicles").select("branch_id").limit(1);
  return !error;
}

export async function listRoutes(businessId: string): Promise<TransportRoute[]> {
  const admin = createAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("transport_routes")
    .select("id, code, origin, destination")
    .eq("business_id", businessId);
  return ((data ?? []) as TransportRoute[]).sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
}

export async function listFleet(viewer: BusinessViewer): Promise<FleetVehicle[]> {
  const admin = createAdminClient();
  if (!admin) return [];
  const [summaries, { data }] = await Promise.all([
    getBranchCardSummaries(viewer.businessId),
    admin.from("transport_vehicles").select(VEHICLE_COLUMNS).eq("business_id", viewer.businessId),
  ]);
  const rows = new Map(((data ?? []) as VehicleRow[]).map((r) => [r.branch_id, r]));
  const mine = summaries.filter((s) => rows.has(s.branch.id) && canActOnBranch(viewer, s.branch.id));
  const branchIds = mine.map((s) => s.branch.id);
  const [onBoard, today] = await Promise.all([countOnBoard(branchIds), getPassengerStats(branchIds, 1)]);

  return mine.map((s) => ({
    ...toVehicle(rows.get(s.branch.id)!, s.branch),
    screens: s.devices.length,
    screensOnline: s.onlineDeviceCount,
    lastSeenAt: s.lastSeenAt,
    // A switched-off screen leaves its last song in the database.
    nowPlaying: s.isPlaying && s.onlineDeviceCount > 0 ? (s.nowPlaying?.title ?? null) : null,
    onBoard: onBoard.get(s.branch.id) ?? 0,
    passengersToday: today.byBranch[s.branch.id] ?? 0,
  }));
}

export async function getVehicle(viewer: BusinessViewer, idOrSlug: string): Promise<{ vehicle: Vehicle; branch: Branch } | null> {
  const admin = createAdminClient();
  const branch = await getBranchByIdOrSlug(viewer.businessId, idOrSlug);
  if (!admin || !branch || branch.archivedAt || !canActOnBranch(viewer, branch.id)) return null;
  const { data } = await admin.from("transport_vehicles").select(VEHICLE_COLUMNS).eq("branch_id", branch.id).maybeSingle();
  return data ? { vehicle: toVehicle(data as VehicleRow, branch), branch } : null;
}

/** Passengers whose phone checked in recently, per vehicle. */
export async function countOnBoard(branchIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const admin = createAdminClient();
  if (!admin || !branchIds.length) return out;
  const { data } = await admin
    .from("vehicle_rides")
    .select("branch_id, actor_id")
    .in("branch_id", branchIds)
    .gte("last_seen_at", new Date(Date.now() - ON_BOARD_WINDOW_MS).toISOString());
  // By person: a ride across midnight has a row for each day.
  const seen = new Set<string>();
  for (const row of (data ?? []) as { branch_id: string; actor_id: string }[]) {
    const key = `${row.branch_id}|${row.actor_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.set(row.branch_id, (out.get(row.branch_id) ?? 0) + 1);
  }
  return out;
}

/** Real passenger counts for the last `days` local days, zero-filled. */
export async function getPassengerStats(branchIds: string[], days: number): Promise<PassengerStats> {
  const now = Date.now();
  const dates = Array.from({ length: days }, (_, i) => rideDate(new Date(now - (days - 1 - i) * DAY_MS)));
  const empty: PassengerStats = { days: dates.map((date) => ({ date, passengers: 0 })), total: 0, genres: [], byBranch: {} };
  const admin = createAdminClient();
  if (!admin || !branchIds.length) return empty;

  const args = { p_branches: branchIds, p_from: dates[0] };
  const [rides, genres] = await Promise.all([admin.rpc("vehicle_ride_stats", args), admin.rpc("vehicle_genre_stats", args)]);
  const perDay = new Map<string, number>();
  const byBranch: Record<string, number> = {};
  let total = 0;
  for (const row of (rides.data ?? []) as { branch_id: string; ride_date: string; passengers: number }[]) {
    perDay.set(row.ride_date, (perDay.get(row.ride_date) ?? 0) + row.passengers);
    byBranch[row.branch_id] = (byBranch[row.branch_id] ?? 0) + row.passengers;
    total += row.passengers;
  }
  return {
    days: dates.map((date) => ({ date, passengers: perDay.get(date) ?? 0 })),
    total,
    genres: (genres.data ?? []) as PassengerStats["genres"],
    byBranch,
  };
}
