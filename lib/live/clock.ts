import type { LiveMessage, LivePlayback } from "./types";

/** Where the song is at a moment in server time. */
export function positionAt(p: Pick<LivePlayback, "positionMs" | "at" | "isPlaying" | "durationMs">, now: number): number {
  const ms = p.positionMs + (p.isPlaying ? Math.max(0, now - p.at) : 0);
  return p.durationMs ? Math.min(ms, p.durationMs) : ms;
}

/** Past this much beyond its end, a song is over even if nobody has said so. */
const OVERDUE = 5_000;
/** Without a known length, assume nothing runs longer than this. */
const LONGEST = 15 * 60_000;

/** Whether the next song is due, given that nobody is going to tell us. */
export function isOverdue(p: LivePlayback, now: number): boolean {
  if (!p.track) return true;
  if (!p.isPlaying) return false;
  return p.positionMs + (now - p.at) > (p.durationMs ?? LONGEST) + OVERDUE;
}

/** Whether to believe someone who says the song just ended. */
export function couldHaveEnded(p: LivePlayback, now: number): boolean {
  if (!p.track || !p.isPlaying) return false;
  const ms = p.positionMs + (now - p.at);
  return p.durationMs ? ms >= p.durationMs - 8_000 : ms >= 30_000;
}

/** Our guess at server time. Keeps the reply that came back fastest, since it's the most exact. */
export interface Clock { offset: number; trip: number; at: number }
export function readClock(before: Clock | null, sent: number, got: number, serverNow: number): Clock {
  const next = { offset: serverNow + (got - sent) / 2 - got, trip: got - sent, at: got };
  // An old good reading beats a new bad one, for a while: clocks drift slowly.
  return before && before.trip <= next.trip && got - before.at < 10 * 60_000 ? before : next;
}

/** How far off is worth a jump. Patchy networks get more room, since every jump costs a reload. */
export const allowedDrift = (recentJumps: number): number => Math.min(2_000 + recentJumps * 2_000, 8_000);

/** What the server has, plus what we've sent that it doesn't have yet. */
export const withPending = (server: LiveMessage[], pending: LiveMessage[]): LiveMessage[] => {
  const known = new Set(server.map((m) => m.id));
  return [...server, ...pending.filter((m) => !known.has(m.id))];
};
