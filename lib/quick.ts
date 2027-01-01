import type * as chats from "@/app/dashboard/chats/actions";
import type * as likes from "@/app/dashboard/likes/actions";
import type * as people from "@/app/dashboard/people/actions";
import type * as social from "@/lib/social/actions";

/**
 * Small things the app does in the background, on its own or alongside a tap.
 *
 * These go over a plain request, never as Server Actions called from the page:
 * Next runs those one at a time, and one that finishes while someone is on
 * their way to another page brings them back to the page they just left.
 */
export interface Quick {
  counts: typeof chats.getCountsAction;
  pendingVoice: typeof chats.listPendingVoiceNotesAction;
  describe: typeof chats.getMessageNotificationAction;
  voiceUrl: typeof chats.getVoiceNoteUrlAction;
  voicePlayed: typeof chats.markVoiceNotePlayedAction;
  sharePlayed: typeof chats.trackSharePlayedAction;
  read: typeof chats.markReadAction;
  played: typeof social.logPlayAction;
  like: typeof likes.likeTrack;
  unlike: typeof likes.unlikeTrack;
  follow: typeof people.followAction;
  seen: typeof people.seeActivityAction;
}

/** Throws when it didn't get through. */
export async function quick<K extends keyof Quick>(what: K, ...args: Parameters<Quick[K]>): Promise<Awaited<ReturnType<Quick[K]>>> {
  const res = await fetch("/api/quick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ do: what, args }), keepalive: true });
  if (!res.ok) throw new Error(`${what} failed`);
  return ((await res.json()) as { result: Awaited<ReturnType<Quick[K]>> }).result;
}
