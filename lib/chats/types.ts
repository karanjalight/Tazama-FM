import type { Face, Post, Song } from "@/lib/social/types";

export type SharedTrack = Pick<Song, "youtubeId" | "title" | "artist"> & { thumbnailUrl: string | null };

/** `path` is a private Storage object path, never a public URL — playback
 * always goes through a fresh signed URL fetched right before playing. */
export interface VoiceNote { path: string; durationMs: number }

export type MessageKind = "text" | "track" | "voice" | "room" | "post";

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  kind: MessageKind;
  body: string | null;
  track: Song | null;
  voice: VoiceNote | null;
  room: { slug: string; name: string } | null;
  /** A shared post. Null when it's gone or hidden from the reader. */
  post: Post | null;
  /** The song on the story this answers. */
  story: Song | null;
  replyTo: { id: string; senderId: string; text: string } | null;
  reactions: { emoji: string; people: string[] }[];
  deleted: boolean;
  createdAt: string;
  /** Set only in the browser while it's on its way. */
  status?: "sending" | "failed";
}

export interface ChatPerson { id: string; readAt: string }

export interface ConversationSummary {
  id: string;
  kind: "dm" | "group";
  name: string;
  people: Face[];
  last: { text: string; mine: boolean; at: string; by: string } | null;
  unread: number;
}

export interface ThreadPage {
  messages: ChatMessage[];
  /** Everyone else in the chat, and how far they've read. */
  read: ChatPerson[];
  more: boolean;
}

export interface SendMessageInput {
  kind: MessageKind;
  body?: string;
  track?: SharedTrack;
  voice?: VoiceNote;
  replyTo?: string;
  meta?: { story?: Song; postId?: string; slug?: string; name?: string };
}
