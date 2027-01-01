import type { SubscriptionPlan } from "@/lib/billing/plans";
import type { Person, Song } from "@/lib/social/types";

export interface LiveRoomInfo { id: string; slug: string; name: string; about: string; access: "public" | "private"; genres: string[]; hostId: string }

/** What's on. `positionMs` was true at `at` (server time); while it's playing, the clock does the rest. */
export interface LivePlayback {
  track: Song | null;
  positionMs: number;
  isPlaying: boolean;
  at: number;
  /** Goes up with every change, so two people reporting the same thing only count once. */
  version: number;
  durationMs: number | null;
  /** Who asked for it; null when Tazama picked. */
  by: string | null;
  skips: string[];
  recent: (Song & { by: string | null })[];
}

export interface LiveRequest { id: string; track: Song; by: string | null; votes: number; mine: boolean }

export interface LiveMessage {
  id: string;
  /** Null when the room itself speaks. */
  by: string | null;
  kind: "text" | "request" | "join" | "playing";
  body: string;
  track: Song | null;
  queueId: string | null;
  at: number;
  /** Only on messages still on their way out. */
  status?: "sending" | "failed";
}

export type LiveStatus = "in" | "full" | "ended" | "removed";

/** A room as one person sees it. */
export interface LiveState {
  room: LiveRoomInfo;
  status: LiveStatus;
  me: string;
  plan: SubscriptionPlan;
  cap: number;
  /** The host's free listening time is used up. */
  spent: boolean;
  now: number;
  here: string[];
  playback: LivePlayback;
  queue: LiveRequest[];
  messages: LiveMessage[];
  /** Everyone here, and everyone who said or asked for something. */
  people: Person[];
}

export type LiveAct =
  | { do: "say"; id: string; text: string }
  | { do: "request"; id: string; track: Song }
  | { do: "vote" | "unvote" | "unqueue" | "unsay" | "kick"; id: string }
  | { do: "skip" | "ended"; version: number }
  | { do: "pause" | "resume" | "leave" | "open" | "end" };
