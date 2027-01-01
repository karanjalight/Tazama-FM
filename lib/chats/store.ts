/** Conversations and messages. SERVER ONLY: every read and write checks membership here. */
import { createAdminClient } from "@/lib/supabase/admin";
import { getPeople, toFace } from "@/lib/social/people";
import { getPosts } from "@/lib/social/posts";
import { isUuid, readSong } from "@/lib/social/song";
import { removeVoiceNote } from "@/lib/voice/store";
import type { Face } from "@/lib/social/types";
import type { ChatMessage, ConversationSummary, MessageKind, SendMessageInput, ThreadPage } from "./types";

export const REACTIONS = ["❤️", "🔥", "😂", "😮", "😢", "🙌"];
const PAGE = 40;

interface Row {
  id: string; conversation_id: string; sender_id: string; kind: MessageKind; body: string | null; youtube_id: string | null; title: string | null; artist: string | null;
  voice_path: string | null; voice_duration_ms: number | null; reply_to: string | null; meta: Record<string, unknown> | null; deleted_at: string | null; created_at: string;
}

/** A message in a few words, for the list, a quote or a notification. */
function inWords(r: Pick<Row, "kind" | "body" | "title" | "deleted_at">): string {
  if (r.deleted_at) return "Message unsent";
  if (r.kind === "track") return `🎵 ${r.title ?? "A song"}`;
  if (r.kind === "voice") return "🎙️ Voice note";
  if (r.kind === "room") return "🎧 Let’s listen together";
  if (r.kind === "post") return r.body || "Shared a post";
  return r.body ?? "";
}

export async function isParticipant(conversationId: string, userId: string): Promise<boolean> {
  if (!isUuid(conversationId)) return false;
  const { data } = (await createAdminClient()?.from("conversation_participants").select("user_id").eq("conversation_id", conversationId).eq("user_id", userId).maybeSingle()) ?? {};
  return Boolean(data);
}

/** Rows to messages, with quotes, reactions and shared posts, for this reader. */
async function dress(rows: Row[], reader: string): Promise<ChatMessage[]> {
  const admin = createAdminClient();
  if (!admin || !rows.length) return [];
  const quoted = [...new Set(rows.flatMap((r) => r.reply_to ?? []))];
  const postIds = [...new Set(rows.flatMap((r) => (r.kind === "post" && !r.deleted_at && isUuid(r.meta?.postId) ? [r.meta.postId] : [])))];
  const [{ data: reactions }, { data: quotes }, posts] = await Promise.all([
    admin.from("message_reactions").select("message_id, user_id, emoji").in("message_id", rows.map((r) => r.id)).order("created_at"),
    quoted.length ? admin.from("messages").select("id, sender_id, kind, body, title, deleted_at").in("id", quoted) : { data: [] },
    getPosts(reader, postIds),
  ]);
  const quote = new Map((quotes ?? []).map((q) => [q.id as string, q as unknown as Row]));
  const post = new Map(posts.map((p) => [p.id, p]));
  return rows.map((r) => {
    const gone = r.deleted_at !== null;
    const q = r.reply_to ? quote.get(r.reply_to) : undefined;
    const given = new Map<string, string[]>();
    for (const x of reactions ?? []) if (x.message_id === r.id) given.set(x.emoji as string, [...(given.get(x.emoji as string) ?? []), x.user_id as string]);
    return {
      id: r.id, conversationId: r.conversation_id, senderId: r.sender_id, kind: r.kind, createdAt: r.created_at, deleted: gone,
      body: gone ? null : r.body,
      track: !gone && r.kind === "track" ? readSong({ youtubeId: r.youtube_id, title: r.title, artist: r.artist }) : null,
      voice: !gone && r.kind === "voice" && r.voice_path ? { path: r.voice_path, durationMs: r.voice_duration_ms ?? 0 } : null,
      room: !gone && r.kind === "room" && typeof r.meta?.slug === "string" ? { slug: r.meta.slug, name: String(r.meta.name ?? "Listening room") } : null,
      post: !gone && typeof r.meta?.postId === "string" ? (post.get(r.meta.postId) ?? null) : null,
      story: gone ? null : readSong(r.meta?.story),
      replyTo: q && !gone ? { id: q.id, senderId: q.sender_id, text: inWords(q).slice(0, 120) } : null,
      reactions: gone ? [] : [...given].map(([emoji, people]) => ({ emoji, people })),
    };
  });
}

/** True when anyone in the chat and this person have blocked each other. Groups carry on. */
async function isBlocked(conversationId: string, userId: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return true;
  const [{ data: chat }, { data: others }, { data: hidden }] = await Promise.all([
    admin.from("conversations").select("kind").eq("id", conversationId).maybeSingle(),
    admin.from("conversation_participants").select("user_id").eq("conversation_id", conversationId).neq("user_id", userId),
    admin.rpc("hidden_from", { p_viewer: userId }),
  ]);
  return chat?.kind === "dm" && (others ?? []).some((o) => ((hidden ?? []) as string[]).includes(o.user_id as string));
}

/** The chat between two people, opened if there isn't one. Null if either has blocked the other. */
export async function openDm(from: string, to: string): Promise<string | null> {
  if (!isUuid(from) || !isUuid(to)) return null;
  const { data, error } = (await createAdminClient()?.rpc("open_dm", { p_from: from, p_to: to })) ?? {};
  if (error) console.error("opening a chat failed", error.message);
  return (data as string | null) ?? null;
}

/** A group of three or more. People who have blocked the creator, or are blocked, are left out. */
export async function createGroup(creator: string, people: string[], name: string): Promise<string | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const allowed = [...(await getPeople(creator, people.slice(0, 49))).keys()];
  if (allowed.length < 3) return null;
  const { data: chat } = await admin.from("conversations").insert({ kind: "group", created_by: creator, name: name.trim().slice(0, 60) || null }).select("id").single();
  if (!chat) return null;
  const { error } = await admin.from("conversation_participants").insert(allowed.map((id) => ({ conversation_id: chat.id, user_id: id })));
  return error ? null : (chat.id as string);
}

export async function leaveGroup(conversationId: string, userId: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin || !isUuid(conversationId)) return false;
  const { data } = await admin.from("conversations").select("kind").eq("id", conversationId).maybeSingle();
  if (data?.kind !== "group") return false;
  return !(await admin.from("conversation_participants").delete().eq("conversation_id", conversationId).eq("user_id", userId)).error;
}

const firstNames = (people: Face[]) => people.map((p) => p.name.split(" ")[0]).slice(0, 3).join(", ") + (people.length > 3 ? ` and ${people.length - 3} more` : "");

/** Every chat someone is in, latest first. Pass `only` for just one. */
export async function listChats(userId: string, only?: string): Promise<ConversationSummary[]> {
  if (only && !isUuid(only)) return [];
  const { data, error } = (await createAdminClient()?.rpc("chat_list", { p_user: userId, p_only: only ?? null })) ?? {};
  if (error) console.error("reading chats failed", error.message);
  const list = (data ?? []) as { id: string; kind: "dm" | "group"; name: string | null; people: { id: string }[] | null; last: Row | null; unread: number }[];
  const faces = await getPeople(userId, list.flatMap((c) => (c.people ?? []).map((p) => p.id)), true);
  return list.map((c) => {
    const people = (c.people ?? []).flatMap((p) => { const f = faces.get(p.id); return f ? [toFace(f)] : []; });
    return {
      id: c.id, kind: c.kind, people, unread: c.unread,
      name: c.kind === "group" ? c.name || firstNames(people) || "Group" : (people[0]?.name ?? "Tazama listener"),
      last: c.last && { text: inWords(c.last), mine: c.last.sender_id === userId, at: c.last.created_at, by: c.last.sender_id },
    };
  });
}

/** How many chats have something new in them. */
export async function countUnreadConversations(userId: string): Promise<number> {
  const { data } = (await createAdminClient()?.rpc("chat_list", { p_user: userId })) ?? {};
  return ((data ?? []) as { unread: number }[]).filter((c) => c.unread > 0).length;
}

/** A page of a chat, oldest first. Null for anyone who isn't in it. */
export async function readThread(conversationId: string, userId: string, before?: string | null): Promise<ThreadPage | null> {
  const admin = createAdminClient();
  if (!admin || !(await isParticipant(conversationId, userId))) return null;
  let query = admin.from("messages").select("*").eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(PAGE + 1);
  if (before) query = query.lt("created_at", before);
  const [{ data }, { data: others }] = await Promise.all([query, admin.from("conversation_participants").select("user_id, last_read_at").eq("conversation_id", conversationId).neq("user_id", userId)]);
  const rows = (data ?? []) as Row[];
  return {
    messages: await dress(rows.slice(0, PAGE).reverse(), userId),
    read: (others ?? []).map((o) => ({ id: o.user_id as string, readAt: o.last_read_at as string })),
    more: rows.length > PAGE,
  };
}

export async function threadBlocked(conversationId: string, userId: string): Promise<boolean> {
  return isBlocked(conversationId, userId);
}

/** Every song ever shared in a chat, newest first: the chat's mixtape. */
export async function threadSongs(conversationId: string, userId: string) {
  if (!(await isParticipant(conversationId, userId))) return [];
  const { data } = (await createAdminClient()?.from("messages").select("youtube_id, title, artist, sender_id").eq("conversation_id", conversationId).eq("kind", "track").is("deleted_at", null).order("created_at", { ascending: false }).limit(200)) ?? {};
  const seen = new Set<string>();
  return (data ?? []).flatMap((r) => {
    const song = readSong({ youtubeId: r.youtube_id, title: r.title, artist: r.artist });
    return song && !seen.has(song.youtubeId) && seen.add(song.youtubeId) ? [{ ...song, by: r.sender_id as string }] : [];
  });
}

export async function getMessageById(messageId: string, reader = ""): Promise<ChatMessage | null> {
  if (!isUuid(messageId)) return null;
  const { data } = (await createAdminClient()?.from("messages").select("*").eq("id", messageId).maybeSingle()) ?? {};
  return data ? ((await dress([data as Row], reader))[0] ?? null) : null;
}

/** Send a message. Null if the sender isn't in the chat, or it's blocked. */
export async function sendMessage(conversationId: string, senderId: string, input: SendMessageInput): Promise<ChatMessage | null> {
  const admin = createAdminClient();
  if (!admin || !(await isParticipant(conversationId, senderId)) || (await isBlocked(conversationId, senderId))) return null;
  const body = input.body?.trim().slice(0, 2000) || null;
  const track = input.kind === "track" ? readSong(input.track) : null;
  const meta = input.meta ?? null;
  if (input.kind === "text" && !body) return null;
  if (input.kind === "track" && !track) return null;
  if (input.kind === "voice" && !input.voice?.path) return null;
  if (input.kind === "room" && !meta?.slug) return null;
  if (input.kind === "post" && !isUuid(meta?.postId)) return null;
  let replyTo: string | null = null;
  if (isUuid(input.replyTo)) {
    // A quote has to come from this same chat.
    const { data } = await admin.from("messages").select("id").eq("id", input.replyTo).eq("conversation_id", conversationId).maybeSingle();
    replyTo = (data?.id as string | undefined) ?? null;
  }
  const { data, error } = await admin.from("messages").insert({
    conversation_id: conversationId, sender_id: senderId, kind: input.kind, body, reply_to: replyTo, meta,
    youtube_id: track?.youtubeId ?? null, title: track?.title ?? null, artist: track?.artist ?? null, thumbnail_url: track?.thumbnailUrl ?? null,
    voice_path: input.voice?.path ?? null, voice_duration_ms: input.voice?.durationMs ?? null,
  }).select("*").single();
  if (error) console.error("sending failed", error.message);
  return data ? ((await dress([data as Row], senderId))[0] ?? null) : null;
}

/** One reaction each; the same one again takes it back. */
export async function react(messageId: string, userId: string, emoji: string | null): Promise<boolean> {
  const admin = createAdminClient();
  const message = await getMessageById(messageId);
  if (!admin || !message || message.deleted || !(await isParticipant(message.conversationId, userId)) || (emoji !== null && !REACTIONS.includes(emoji))) return false;
  const table = admin.from("message_reactions");
  const { error } = emoji === null ? await table.delete().eq("message_id", messageId).eq("user_id", userId) : await table.upsert({ message_id: messageId, user_id: userId, emoji });
  return !error;
}

export async function unsend(messageId: string, userId: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin || !isUuid(messageId)) return false;
  const { data: old } = await admin.from("messages").select("voice_path").eq("id", messageId).eq("sender_id", userId).maybeSingle();
  const { data, error } = await admin.from("messages").update({ deleted_at: new Date().toISOString(), body: null, youtube_id: null, title: null, artist: null, thumbnail_url: null, voice_path: null, meta: null }).eq("id", messageId).eq("sender_id", userId).is("deleted_at", null).select("id");
  if (error || !data?.length) return false;
  if (old?.voice_path) await removeVoiceNote(old.voice_path as string);
  return true;
}

export async function markRead(conversationId: string, userId: string): Promise<void> {
  if (!isUuid(conversationId)) return;
  await createAdminClient()?.from("conversation_participants").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", conversationId).eq("user_id", userId);
}

/** Who wrote it and what it says, for a notification. */
export async function describeMessage(messageId: string, reader: string): Promise<{ senderName: string; preview: string; conversationId: string } | null> {
  const admin = createAdminClient();
  if (!admin || !isUuid(messageId)) return null;
  const { data } = await admin.from("messages").select("*").eq("id", messageId).maybeSingle();
  const row = data as Row | null;
  if (!row || row.sender_id === reader || !(await isParticipant(row.conversation_id, reader))) return null;
  const sender = (await getPeople(reader, [row.sender_id])).get(row.sender_id);
  return sender ? { senderName: sender.name, preview: inWords(row).slice(0, 140), conversationId: row.conversation_id } : null;
}
