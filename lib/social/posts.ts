/** Posts, battles, comments and activity. SERVER ONLY. */
import { getCatalog } from "@/lib/music/catalog";
import { buildCharts } from "@/lib/music/home";
import { noise } from "@/lib/music/rank";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPeople, toFace } from "./people";
import { isUuid, readSong } from "./song";
import type { Activity, Comment, FeedPage, Post, Song } from "./types";

interface Row {
  id: string; userId: string | null; kind: Post["kind"]; caption: string; tracks: unknown[]; card: Post["card"]; day: string | null; at: string;
  likes: number; liked: boolean; likedBy: string | null; comments: number; votes: [number, number]; vote: 0 | 1 | null;
}

export async function getPosts(viewer: string, ids: string[]): Promise<Post[]> {
  const list = ids.filter(isUuid);
  if (!list.length) return [];
  const { data, error } = (await createAdminClient()?.rpc("social_posts", { p_viewer: viewer, p_ids: list })) ?? {};
  if (error) console.error("reading posts failed", error.message);
  const found = (data ?? []) as Row[];
  const people = await getPeople(viewer, found.flatMap((p) => p.userId ?? []));
  return found.flatMap((p) => {
    const by = p.userId ? people.get(p.userId) : null;
    if (by === undefined) return [];
    const tracks = p.tracks.flatMap((t) => readSong(t) ?? []);
    if (tracks.length !== { track: 1, battle: 2, character: 0 }[p.kind]) return [];
    const { userId, day, ...rest } = p;
    return [{ ...rest, by: by && toFace(by), tracks, daily: day !== null, mine: userId === viewer }];
  });
}

export async function getFeed(viewer: string, scope: "all" | "following" | "user", opts: { user?: string; before?: string | null; limit?: number } = {}): Promise<FeedPage> {
  const limit = opts.limit ?? 10;
  const { data, error } = (await createAdminClient()?.rpc("social_feed", { p_viewer: viewer, p_scope: scope, p_user: opts.user ?? null, p_before: opts.before ?? null, p_limit: limit })) ?? {};
  if (error) console.error("reading the feed failed", error.message);
  const places = (data ?? []) as { id: string; place: string }[];
  return { posts: await getPosts(viewer, places.map((p) => p.id)), next: places.length === limit ? places[places.length - 1].place : null };
}

/** Today's two songs, chosen once a day from what's hot, for everyone to vote on. */
export async function dailyBattle(viewer: string): Promise<Post | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const day = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
  let { data } = await admin.from("posts").select("id").eq("day", day).maybeSingle();
  if (!data) {
    const catalog = await getCatalog();
    const sound = (id: string) => catalog.byId.get(id)?.tags[0];
    // Kenya's chart if there is one, else what's hot here. A fair fight is two artists with the same sound.
    const pairs = buildCharts(catalog, "KE").slice(0, 2).map(({ entries }) => {
      const order = entries.map((e) => e.track).filter((t) => t.artist && readSong(t)).sort((x, y) => noise(day + x.youtubeId) - noise(day + y.youtubeId));
      for (const x of order) {
        const y = order.find((t) => t.artist !== x.artist && sound(t.youtubeId) && sound(t.youtubeId) === sound(x.youtubeId));
        if (y) return [x, y];
      }
      return null;
    });
    const pair = pairs.find((p) => p !== null);
    if (!pair) return null;
    await admin.from("posts").upsert({ kind: "battle", day, tracks: pair.map(readSong) }, { onConflict: "day", ignoreDuplicates: true });
    // Asked differently on purpose: an identical read in one render gets the first answer again.
    ({ data } = await admin.from("posts").select("id, day").eq("day", day).maybeSingle());
  }
  return data ? ((await getPosts(viewer, [data.id as string]))[0] ?? null) : null;
}

export async function getComments(viewer: string, postId: string): Promise<Comment[]> {
  if (!isUuid(postId) || !(await getPosts(viewer, [postId])).length) return [];
  const { data } = (await createAdminClient()?.from("post_comments").select("id, user_id, body, track, created_at").eq("post_id", postId).eq("hidden", false).order("created_at").limit(300)) ?? {};
  const people = await getPeople(viewer, (data ?? []).map((c) => c.user_id as string));
  return (data ?? []).flatMap((c) => {
    const by = people.get(c.user_id as string);
    return by ? [{ id: c.id as string, by: toFace(by), body: c.body as string, track: readSong(c.track), at: c.created_at as string, mine: by.you }] : [];
  });
}

/** Tell someone, unless it's themselves. */
async function tell(userId: string | null | undefined, actorId: string, kind: Activity["kind"], postId?: string, commentId?: string): Promise<void> {
  if (!userId || userId === actorId) return;
  const { error } = (await createAdminClient()?.from("social_activity").insert({ user_id: userId, actor_id: actorId, kind, post_id: postId ?? null, comment_id: commentId ?? null })) ?? {};
  // 23505: they were told already.
  if (error && error.code !== "23505") console.error("saving activity failed", error.message);
}

/** True when this person has made fewer than `most` of something in the last day. */
async function underLimit(table: "posts" | "post_comments", userId: string, most: number): Promise<boolean> {
  const { count } = (await createAdminClient()?.from(table).select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", new Date(Date.now() - 86_400_000).toISOString())) ?? {};
  return (count ?? 0) < most;
}

export async function addPost(userId: string, input: { kind: Post["kind"]; caption: string; tracks: Song[]; card?: Post["card"] }): Promise<string | null> {
  if (!(await underLimit("posts", userId, 30))) return null;
  const { data, error } = (await createAdminClient()?.from("posts").insert({ user_id: userId, kind: input.kind, caption: input.caption.trim().slice(0, 500), tracks: input.tracks, card: input.card ?? null }).select("id").single()) ?? {};
  if (error) console.error("posting failed", error.message);
  return (data?.id as string | undefined) ?? null;
}

const ownerOf = async (postId: string) => (await createAdminClient()?.from("posts").select("user_id").eq("id", postId).maybeSingle())?.data?.user_id as string | null | undefined;

export async function setLike(userId: string, postId: string, on: boolean): Promise<string | null | false> {
  const table = createAdminClient()?.from("post_likes");
  if (!table || !(await getPosts(userId, [postId])).length) return false;
  const { error } = on ? await table.upsert({ post_id: postId, user_id: userId }, { ignoreDuplicates: true }) : await table.delete().eq("post_id", postId).eq("user_id", userId);
  if (error) return false;
  const owner = (await ownerOf(postId)) ?? null;
  if (on) await tell(owner, userId, "like", postId);
  return owner;
}

export async function setVote(userId: string, postId: string, choice: 0 | 1): Promise<boolean> {
  const [post] = await getPosts(userId, [postId]);
  if (post?.kind !== "battle") return false;
  const { error } = (await createAdminClient()!.from("post_votes").upsert({ post_id: postId, user_id: userId, choice })) ?? {};
  if (!error) await tell(post.by?.id, userId, "vote", postId);
  return !error;
}

export async function addComment(userId: string, postId: string, body: string, track: Song | null): Promise<string | null> {
  const [post] = await getPosts(userId, [postId]);
  if (!post || !(await underLimit("post_comments", userId, 200))) return null;
  const { data } = await createAdminClient()!.from("post_comments").insert({ post_id: postId, user_id: userId, body: body.trim().slice(0, 500), track }).select("id").single();
  if (data) await tell(post.by?.id, userId, "comment", postId, data.id as string);
  return (data?.id as string | undefined) ?? null;
}

export async function setFollowing(userId: string, otherId: string, on: boolean): Promise<boolean> {
  const table = createAdminClient()?.from("user_follows");
  if (!table || userId === otherId || !isUuid(otherId)) return false;
  if (!on) return !(await table.delete().eq("follower_id", userId).eq("followee_id", otherId)).error;
  // Nobody can follow someone who has blocked them, or whom they've blocked.
  if (!(await getPeople(userId, [otherId])).has(otherId)) return false;
  const { error } = await table.upsert({ follower_id: userId, followee_id: otherId }, { ignoreDuplicates: true });
  if (!error) await tell(otherId, userId, "follow");
  return !error;
}

export async function getActivity(userId: string): Promise<Activity[]> {
  const admin = createAdminClient();
  if (!admin) return [];
  const { data } = await admin.from("social_activity").select("id, actor_id, kind, post_id, seen_at, created_at, post_comments(body, track), posts(kind, tracks)").eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
  const people = await getPeople(userId, (data ?? []).map((a) => a.actor_id as string));
  return (data ?? []).flatMap((a) => {
    const by = people.get(a.actor_id as string);
    if (!by) return [];
    const comment = a.post_comments as unknown as { body: string; track: { title?: string } | null } | null;
    const post = a.posts as unknown as { tracks: unknown[] } | null;
    return [{
      id: a.id as string, by: { ...toFace(by), followed: by.followed }, kind: a.kind as Activity["kind"], at: a.created_at as string, fresh: a.seen_at === null,
      post: a.post_id ? { id: a.post_id as string, image: readSong(post?.tracks?.[0])?.thumbnailUrl ?? null } : null,
      text: comment ? comment.body || (comment.track?.title ?? null) : null,
    }];
  });
}

export async function countActivity(userId: string): Promise<number> {
  const { count } = (await createAdminClient()?.from("social_activity").select("id", { count: "exact", head: true }).eq("user_id", userId).is("seen_at", null)) ?? {};
  return count ?? 0;
}
export async function seeActivity(userId: string): Promise<void> {
  await createAdminClient()?.from("social_activity").update({ seen_at: new Date().toISOString() }).eq("user_id", userId).is("seen_at", null);
}
