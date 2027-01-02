/** Live rooms for listeners. SERVER ONLY. */
import { listDislikedIds } from "@/lib/likes/store";
import { FREE_MINUTES_CAP, PLANS } from "@/lib/billing/plans";
import { DEFAULT_GENRES } from "@/lib/genres";
import { buildSuggestions } from "@/lib/rooms/suggestions";
import { getPeople, toFace } from "@/lib/social/people";
import { isUuid, readSong } from "@/lib/social/song";
import type { Face, Song } from "@/lib/social/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { couldHaveEnded, isOverdue } from "./clock";
import type { LiveAct, LiveMessage, LivePlayback, LiveRequest, LiveState } from "./types";

const CAPS = Object.fromEntries(Object.values(PLANS).map((p) => [p.id, p.listenerCap]));
const FREE_MS = FREE_MINUTES_CAP * 60_000;

type Raw = Omit<LiveState, "me" | "people" | "spent" | "playback"> & { playback: (LivePlayback & { heardMs: number }) | null };

async function read(slug: string, me: string, enter: boolean): Promise<Omit<LiveState, "people"> | null> {
  const { data, error } = (await createAdminClient()?.rpc("live_room", { p_slug: slug, p_user: me, p_enter: enter, p_caps: CAPS })) ?? {};
  if (error) console.error("reading a live room failed", error.message);
  const raw = data as Raw | null;
  if (!raw) return null;
  const p = raw.playback;
  return {
    ...raw,
    me,
    spent: raw.plan === "free" && (p?.heardMs ?? 0) >= FREE_MS,
    playback: {
      track: readSong(p?.track), positionMs: p?.positionMs ?? 0, isPlaying: p?.isPlaying ?? false, at: p?.at ?? raw.now, version: p?.version ?? 0,
      durationMs: p?.durationMs ?? null, by: p?.by ?? null, skips: p?.skips ?? [],
      recent: (p?.recent ?? []).flatMap((t) => { const s = readSong(t); return s ? [{ ...s, by: t.by ?? null }] : []; }).slice(0, 15),
    },
    queue: raw.queue.flatMap((q: LiveRequest) => { const track = readSong(q.track); return track ? [{ ...q, track }] : []; }),
    messages: raw.messages.map((m: LiveMessage) => ({ ...m, track: readSong(m.track) })),
  };
}

/** The room as `me` sees it. With `enter`, also counts them as in it. */
export async function getLive(slug: string, me: string, enter: boolean): Promise<LiveState | null> {
  let state = await read(slug, me, enter);
  if (!state) return null;
  // Songs move on by the clock: if everyone dropped off, whoever comes back first brings the room up to date.
  if (state.status === "in" && enter && !state.spent && isOverdue(state.playback, state.now)) {
    await nextSong(state);
    state = (await read(slug, me, false)) ?? state;
  }
  const ids = [state.room.hostId, ...state.here, ...state.messages.map((m) => m.by), ...state.queue.map((q) => q.by), state.playback.by, ...state.playback.recent.map((r) => r.by)];
  const people = await getPeople(me, ids.filter(isUuid));
  return { ...state, people: [...people.values()] };
}

type Room = Pick<LiveState, "room" | "playback" | "queue" | "here">;

/** What the room would like next, beyond what people asked for. */
export async function getIdeas(state: Room, limit: number): Promise<Song[]> {
  const ids = state.here.length ? state.here : [state.room.hostId];
  const [{ data }, never] = await Promise.all([createAdminClient()?.from("profiles").select("genre_preferences").in("id", ids) ?? { data: null }, listDislikedIds(...ids)]);
  const tastes = (data ?? []).flatMap((p) => (p.genre_preferences as string[] | null) ?? []);
  const exclude = [state.playback.track, ...state.playback.recent, ...state.queue.map((q) => q.track)].flatMap((t) => (t ? [t.youtubeId] : []));
  const ask = (skip: string[]) => buildSuggestions({ roomGenres: state.room.genres, participantGenres: tastes.length ? tastes : DEFAULT_GENRES, exclude: [...skip, ...never], limit: Math.max(limit * 2, 20) });
  let songs = await ask(exclude);
  // A small catalogue can run out; better to repeat something than to go quiet.
  if (!songs.length) songs = await ask(exclude.slice(0, 3));
  return songs.flatMap((t) => readSong(t) ?? []).map((t, i) => ({ t, at: i + Math.random() * 10 })).sort((a, b) => a.at - b.at).slice(0, limit).map((x) => x.t);
}

/** Put on the most wanted request, or something that suits the room. */
async function nextSong(state: Room): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  const asked = state.queue[0];
  const options = asked ? [asked.track] : await getIdeas(state, 10);
  const { data } = await admin.from("tracks").select("youtube_id, duration_seconds").in("youtube_id", options.map((s) => s.youtubeId));
  const seconds = new Map((data ?? []).map((t) => [t.youtube_id as string, t.duration_seconds as number | null]));
  // An hour-long mix is fine when someone asks for it, but not as our pick.
  const song = options.find((s) => asked || (seconds.get(s.youtubeId) ?? 200) <= 480) ?? options[0];
  if (!song) return;
  const length = seconds.get(song.youtubeId);
  const plan = await admin.from("subscriptions").select("plan").eq("account_id", state.room.hostId).eq("status", "active").maybeSingle();
  const { error } = await admin.rpc("live_turn", {
    p_room: state.room.id, p_version: state.playback.version, p_track: song, p_duration: length ? length * 1000 : null,
    p_by: asked?.by && isUuid(asked.by) ? asked.by : null, p_queue: asked?.id ?? null, p_cap_ms: (plan.data?.plan ?? "free") === "free" ? FREE_MS : null,
  });
  if (error) console.error("changing the song failed", error.message);
}

export type Answer = "ok" | "already" | "many" | "slow" | "no" | "gone";

/** One thing by one person. The database checks that they're in the room and allowed to. */
export async function act(slug: string, me: string, a: LiveAct): Promise<Answer> {
  const admin = createAdminClient();
  if (!admin) return "no";
  if (a.do === "ended") {
    const state = await read(slug, me, false);
    if (!state || state.status !== "in" || !state.here.includes(me)) return "gone";
    if (state.playback.version === a.version && !state.spent && couldHaveEnded(state.playback, state.now)) await nextSong(state);
    return "ok";
  }
  const { data, error } = await admin.rpc("live_do", {
    p_slug: slug, p_user: me, p_do: a.do,
    p_id: "id" in a ? a.id : null, p_text: a.do === "say" ? a.text : "", p_track: a.do === "request" ? a.track : null, p_version: "version" in a ? a.version : null,
  });
  if (error) { console.error("live room action failed", a.do, error.message); return "no"; }
  if (data === "turn") {
    const state = await read(slug, me, false);
    if (state && state.playback.version === ("version" in a ? a.version : -1)) await nextSong(state);
    return "ok";
  }
  return data as Answer;
}

/** Remember how long a song is, from someone who has it loaded. */
export async function learnLength(roomId: string, version: number, ms: number): Promise<void> {
  await createAdminClient()?.rpc("live_length", { p_room: roomId, p_version: version, p_duration: Math.round(ms) });
}

/** Check and tidy what the browser sent. */
export function readAct(raw: unknown): LiveAct | null {
  const r = raw as Record<string, unknown> | null;
  switch (r?.do) {
    case "say": return isUuid(r.id) && typeof r.text === "string" && r.text.trim() ? { do: "say", id: r.id, text: r.text.slice(0, 500) } : null;
    case "request": { const track = readSong(r.track); return isUuid(r.id) && track ? { do: "request", id: r.id, track } : null; }
    case "vote": case "unvote": case "unqueue": case "unsay": case "kick": return isUuid(r.id) ? { do: r.do, id: r.id } : null;
    case "skip": case "ended": return Number.isInteger(r.version) ? { do: r.do, version: r.version as number } : null;
    case "pause": case "resume": case "leave": case "open": case "end": return { do: r.do };
    default: return null;
  }
}

/** Who is in each of these rooms right now. */
export async function whoIsHere(roomIds: string[]): Promise<Map<string, string[]>> {
  const here = new Map<string, string[]>();
  if (!roomIds.length) return here;
  const { data, error } = (await createAdminClient()?.rpc("live_here", { p_rooms: roomIds })) ?? {};
  if (error) console.error("counting who is in live rooms failed", error.message);
  for (const r of (data ?? []) as { room_id: string; user_id: string }[]) here.set(r.room_id, [...(here.get(r.room_id) ?? []), r.user_id]);
  return here;
}

/** A few faces for each room's card. */
export async function facesIn(viewer: string, rooms: { id: string; here: string[] }[]): Promise<Record<string, Face[]>> {
  const ids = rooms.flatMap((r) => r.here.slice(0, 6));
  if (!ids.length) return {};
  const people = await getPeople(viewer, ids);
  return Object.fromEntries(rooms.map((r) => [r.id, r.here.slice(0, 6).flatMap((id) => { const p = people.get(id); return p ? [toFace(p)] : []; })]));
}
