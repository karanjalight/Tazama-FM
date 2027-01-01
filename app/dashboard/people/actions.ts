"use server";

import { after } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { sendMessage, openDm } from "@/lib/chats/store";
import { awardPoints } from "@/lib/gamification/store";
import { readLook, unlocked, type Look, type LookPart } from "@/lib/social/character";
import { getMe, getMyLook, getPeople, refreshPeople, toFace } from "@/lib/social/people";
import * as posts from "@/lib/social/posts";
import { isUuid, readSong } from "@/lib/social/song";
import type { Comment, Post } from "@/lib/social/types";
import { createAdminClient } from "@/lib/supabase/admin";

type Ok = { ok: boolean; error?: string };
const NO: Ok = { ok: false, error: "That didn’t work. Please try again." };
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function followAction(personId: string, on: boolean): Promise<Ok> {
  const me = await getCurrentProfile();
  if (!me || !(await posts.setFollowing(me.id, personId, on === true))) return NO;
  if (on) after(() => awardPoints(personId, "follower_gained", me.id));
  return { ok: true };
}

export async function likePostAction(postId: string, on: boolean): Promise<Ok> {
  const me = await getCurrentProfile();
  if (!me) return NO;
  const owner = await posts.setLike(me.id, postId, on === true);
  if (owner === false) return NO;
  if (on && owner && owner !== me.id) after(() => awardPoints(owner, "like_received", `${postId}:${me.id}`));
  return { ok: true };
}

export async function voteAction(postId: string, choice: number): Promise<Ok> {
  const me = await getCurrentProfile();
  if (!me || (choice !== 0 && choice !== 1)) return NO;
  return (await posts.setVote(me.id, postId, choice)) ? { ok: true } : NO;
}

export async function commentAction(postId: string, body: string, song?: unknown): Promise<Ok & { comment?: Comment }> {
  const me = await getCurrentProfile();
  const track = readSong(song);
  const said = text(body, 500);
  if (!me || (!said && !track)) return NO;
  const id = await posts.addComment(me.id, postId, said, track);
  const person = id && (await getMe(me));
  return person ? { ok: true, comment: { id, by: toFace(person), body: said, track, at: new Date().toISOString(), mine: true } } : NO;
}

export interface NewPost { kind: Post["kind"]; caption: string; tracks: unknown[] }

export async function postAction(input: NewPost): Promise<Ok & { post?: Post }> {
  const me = await getCurrentProfile();
  if (!me || !input || !Array.isArray(input.tracks)) return NO;
  const tracks = input.tracks.slice(0, 2).flatMap((t) => readSong(t) ?? []);
  const needs = { track: 1, battle: 2, character: 0 }[input.kind];
  if (needs === undefined || tracks.length !== needs || (needs === 2 && tracks[0].youtubeId === tracks[1].youtubeId)) return { ok: false, error: needs === 2 ? "Pick two different songs." : "Pick a song first." };
  let card: Post["card"] = null;
  if (input.kind === "character") {
    const person = await getMe(me);
    if (!person) return NO;
    card = { title: person.character.title, line: person.character.line, character: person.character, level: person.level };
  }
  const id = await posts.addPost(me.id, { kind: input.kind, caption: text(input.caption, 500), tracks, card });
  if (!id) return { ok: false, error: "That didn’t post. You may have reached today’s limit." };
  after(() => awardPoints(me.id, "posted", id));
  return { ok: true, post: (await posts.getPosts(me.id, [id]))[0] };
}

export async function deletePostAction(postId: string): Promise<Ok> {
  const me = await getCurrentProfile();
  if (!me || !isUuid(postId)) return NO;
  const { error } = (await createAdminClient()?.from("posts").delete().eq("id", postId).eq("user_id", me.id)) ?? { error: true };
  return error ? NO : { ok: true };
}
export async function deleteCommentAction(commentId: string): Promise<Ok> {
  const me = await getCurrentProfile();
  if (!me || !isUuid(commentId)) return NO;
  const { error } = (await createAdminClient()?.from("post_comments").delete().eq("id", commentId).eq("user_id", me.id)) ?? { error: true };
  return error ? NO : { ok: true };
}

export async function reportAction(subject: "post" | "comment" | "person" | "live", id: string, reason = ""): Promise<Ok> {
  const me = await getCurrentProfile();
  if (!me || !isUuid(id) || !["post", "comment", "person", "live"].includes(subject)) return NO;
  const { error } = (await createAdminClient()?.rpc("report_social", { p_reporter: me.id, p_subject: subject, p_id: id, p_reason: text(reason, 200) })) ?? { error: true };
  return error ? NO : { ok: true };
}

export async function saveProfileAction(input: { name: string; handle: string; bio: string; look: Partial<Look> | null; anthem: unknown }): Promise<Ok> {
  const me = await getCurrentProfile();
  const mine = me && (await getMyLook(me));
  if (!me || !mine || !input) return NO;
  const handle = text(input.handle, 30).toLowerCase().replace(/^@/, "");
  const name = text(input.name, 60);
  if (name.length < 2) return { ok: false, error: "Add your name." };
  if (!/^[a-z0-9_]{3,30}$/.test(handle)) return { ok: false, error: "Use 3 to 30 letters, numbers or _ for your handle." };
  const look = readLook(input.look);
  // What they already wear or their music gave them is theirs; the rest has to be unlocked.
  const locked = (Object.entries(look) as [LookPart, string][]).some(([part, v]) => mine.me.character.look[part] !== v && mine.natural.look[part] !== v && !unlocked(part, v, mine.me.level));
  if (locked) return { ok: false, error: "That item isn’t unlocked yet." };
  const { error } = (await createAdminClient()?.from("profiles").update({ full_name: name, handle, bio: text(input.bio, 160), look: input.look ? look : null, anthem: readSong(input.anthem) }).eq("id", me.id)) ?? { error: { code: "", message: "no database" } };
  if (error?.code === "23505") return { ok: false, error: "Someone already has that handle." };
  if (error?.code === "23514") return { ok: false, error: "That handle isn’t available." };
  if (error) return NO;
  after(() => refreshPeople([me.id], 1));
  return { ok: true };
}

/** Answer someone's story: it lands in your chat with them, with the song attached. */
export async function replyToStoryAction(personId: string, body: string, song: unknown): Promise<Ok & { chatId?: string }> {
  const me = await getCurrentProfile();
  const story = readSong(song);
  const said = text(body, 500);
  if (!me || !story || !said) return NO;
  const person = (await getPeople(me.id, [personId])).get(personId);
  const chatId = person?.open ? await openDm(me.id, personId) : null;
  const sent = chatId && (await sendMessage(chatId, me.id, { kind: "text", body: said, meta: { story } }));
  return sent ? { ok: true, chatId } : NO;
}

/** Send a post to people, one chat each. */
export async function sharePostAction(postId: string, people: string[], note: string): Promise<Ok & { sent?: number }> {
  const me = await getCurrentProfile();
  if (!me || !Array.isArray(people) || !(await posts.getPosts(me.id, [postId])).length) return NO;
  let sent = 0;
  for (const id of [...new Set(people)].filter(isUuid).slice(0, 10)) {
    const chat = await openDm(me.id, id);
    if (chat && (await sendMessage(chat, me.id, { kind: "post", body: text(note, 500), meta: { postId } }))) sent++;
  }
  return sent ? { ok: true, sent } : NO;
}

export async function seeActivityAction(): Promise<void> {
  const me = await getCurrentProfile();
  if (me) await posts.seeActivity(me.id);
}
