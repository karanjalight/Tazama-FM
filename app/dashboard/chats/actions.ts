"use server";

import { createRoom } from "@/app/rooms/actions";
import { getCurrentProfile } from "@/lib/auth/profile";
import {
  countUnreadConversations, createGroup, describeMessage, getMessageById, isParticipant, leaveGroup,
  markRead, openDm, react, sendMessage, threadSongs, unsend,
} from "@/lib/chats/store";
import type { ChatMessage, SendMessageInput } from "@/lib/chats/types";
import { onSharedTrackPlayed, onTrackShared } from "@/lib/gamification/store";
import { getMe } from "@/lib/social/people";
import { countActivity } from "@/lib/social/posts";
import { readSong } from "@/lib/social/song";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getVoiceNoteSignedUrl, listPendingVoiceNotes, markVoiceNotePlayed, uploadVoiceNote, type PendingVoiceNote,
} from "@/lib/voice/store";

export async function startDmAction(
  otherUserId: string,
): Promise<{ ok: boolean; conversationId?: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false };
  const id = await openDm(profile.id, otherUserId);
  return id ? { ok: true, conversationId: id } : { ok: false };
}

export async function startGroupAction(
  participantIds: string[],
  name: string,
): Promise<{ ok: boolean; conversationId?: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false };
  const id = await createGroup(profile.id, participantIds, name);
  return id ? { ok: true, conversationId: id } : { ok: false };
}

export async function sendMessageAction(
  conversationId: string,
  input: SendMessageInput,
): Promise<{ ok: boolean; message?: ChatMessage }> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false };
  // Rooms, posts and voice notes come from their own actions, which check them first.
  if (input?.kind !== "text" && input?.kind !== "track") return { ok: false };
  const message = await sendMessage(conversationId, profile.id, { kind: input.kind, body: input.body, track: input.track, replyTo: input.replyTo });
  if (!message) return { ok: false };
  if (message.kind === "track") {
    await onTrackShared(profile.id, message.id);
  }
  return { ok: true, message };
}

export async function markReadAction(conversationId: string): Promise<void> {
  const profile = await getCurrentProfile();
  if (!profile) return;
  await markRead(conversationId, profile.id);
}

/**
 * Called when a shared-track card is played from inside a thread. The play
 * itself is already logged by the player's own play() callback (source:
 * "dashboard") — this only awards the original sender points when someone
 * else played their shared track.
 */
export async function trackSharePlayedAction(messageId: string): Promise<void> {
  const profile = await getCurrentProfile();
  if (!profile) return;
  const message = await getMessageById(messageId);
  if (!message || message.kind !== "track" || !message.track) return;
  if (!(await isParticipant(message.conversationId, profile.id))) return;
  if (profile.id !== message.senderId) {
    await onSharedTrackPlayed(message.senderId, messageId);
  }
}

/**
 * Upload a recorded voice note and send it as a message, in one action.
 * `isParticipant` is checked before uploading (not just left to sendMessage's
 * own check) so an unauthorized request never burns storage on a file that
 * can't be attached to a message anyway.
 */
export async function uploadVoiceNoteAction(
  formData: FormData,
): Promise<{ ok: boolean; message?: ChatMessage }> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false };

  const conversationId = formData.get("conversationId");
  const durationMs = formData.get("durationMs");
  const file = formData.get("audio");
  if (
    typeof conversationId !== "string" ||
    typeof durationMs !== "string" ||
    !(file instanceof File)
  ) {
    return { ok: false };
  }
  if (!(await isParticipant(conversationId, profile.id))) return { ok: false };

  const uploaded = await uploadVoiceNote(conversationId, profile.id, file);
  if (!uploaded) return { ok: false };

  const message = await sendMessage(conversationId, profile.id, {
    kind: "voice",
    voice: { path: uploaded.path, durationMs: Number(durationMs) || 0 },
  });
  if (!message) return { ok: false };
  return { ok: true, message };
}

/** A fresh signed URL for playback, re-checking participation on every call. */
export async function getVoiceNoteUrlAction(messageId: string): Promise<{ url: string | null }> {
  const profile = await getCurrentProfile();
  if (!profile) return { url: null };

  const message = await getMessageById(messageId);
  if (!message || message.kind !== "voice" || !message.voice) return { url: null };
  if (!(await isParticipant(message.conversationId, profile.id))) return { url: null };

  const url = await getVoiceNoteSignedUrl(message.voice.path);
  return { url };
}

export async function markVoiceNotePlayedAction(messageId: string): Promise<void> {
  const profile = await getCurrentProfile();
  if (!profile) return;

  const message = await getMessageById(messageId);
  if (!message || message.kind !== "voice") return;
  if (!(await isParticipant(message.conversationId, profile.id))) return;

  await markVoiceNotePlayed(messageId, profile.id);
}

export async function listPendingVoiceNotesAction(): Promise<PendingVoiceNote[]> {
  const profile = await getCurrentProfile();
  if (!profile) return [];
  return listPendingVoiceNotes(profile.id);
}

/** Sender name and a short preview for a toast or phone notification. */
export async function getMessageNotificationAction(messageId: string): Promise<{ senderName: string; preview: string; conversationId: string } | null> {
  const profile = await getCurrentProfile();
  return profile ? describeMessage(messageId, profile.id) : null;
}

/** The numbers on the nav badges. */
export async function getCountsAction(): Promise<{ chats: number; activity: number }> {
  const profile = await getCurrentProfile();
  if (!profile) return { chats: 0, activity: 0 };
  const [chats, activity] = await Promise.all([countUnreadConversations(profile.id), countActivity(profile.id)]);
  return { chats, activity };
}

export async function reactAction(messageId: string, emoji: string | null): Promise<{ ok: boolean }> {
  const profile = await getCurrentProfile();
  return { ok: !!profile && (await react(messageId, profile.id, emoji)) };
}

export async function unsendAction(messageId: string): Promise<{ ok: boolean }> {
  const profile = await getCurrentProfile();
  return { ok: !!profile && (await unsend(messageId, profile.id)) };
}

export async function leaveGroupAction(conversationId: string): Promise<{ ok: boolean }> {
  const profile = await getCurrentProfile();
  return { ok: !!profile && (await leaveGroup(conversationId, profile.id)) };
}

export async function mixtapeAction(conversationId: string) {
  const profile = await getCurrentProfile();
  return profile ? threadSongs(conversationId, profile.id) : [];
}

/** Open a private room for everyone in this chat, starting with a song, and invite them. */
export async function listenTogetherAction(conversationId: string, song: unknown): Promise<{ ok: boolean; message?: ChatMessage; slug?: string }> {
  const profile = await getCurrentProfile();
  const admin = createAdminClient();
  if (!profile || !admin || !(await isParticipant(conversationId, profile.id))) return { ok: false };
  const me = await getMe(profile);
  const first = (me?.name ?? "Tazama").split(" ")[0];
  const room = await createRoom({ name: `${first}’s listening room`, about: "", access: "private", genres: [] });
  if (!room.ok) return { ok: false };
  const [{ data: made }, { data: people }] = await Promise.all([
    admin.from("rooms").select("id, name").eq("slug", room.slug).single(),
    admin.from("conversation_participants").select("user_id").eq("conversation_id", conversationId),
  ]);
  if (!made) return { ok: false };
  const track = readSong(song);
  await Promise.all([
    admin.from("room_members").upsert((people ?? []).filter((p) => p.user_id !== profile.id).map((p) => ({ room_id: made.id, user_id: p.user_id, role: "listener" })), { onConflict: "room_id,user_id" }),
    track && admin.from("room_playback").update({ track, is_playing: true, position_ms: 0, updated_at: new Date().toISOString() }).eq("room_id", made.id),
  ]);
  const message = await sendMessage(conversationId, profile.id, { kind: "room", meta: { slug: room.slug, name: made.name as string } });
  return message ? { ok: true, message, slug: room.slug } : { ok: false };
}
