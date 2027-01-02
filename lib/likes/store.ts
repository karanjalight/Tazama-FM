/**
 * Liked-tracks data layer. **SERVER ONLY.** Writes via the service-role client
 * with ownership enforced here in app code (same pattern as playlists/store.ts).
 * Likes are keyed by (user_id, video_id), so every operation is idempotent.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import type { LikeInput, LikedTrack, Mark } from "@/lib/likes/types";

/** The user's liked tracks, newest first. */
export async function listLikes(userId: string): Promise<LikedTrack[]> {
  const admin = createAdminClient();
  if (!admin) return [];

  const { data } = await admin
    .from("liked_tracks")
    .select("video_id, title, artist, thumbnail_url, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  return (data ?? []).map((r) => ({
    videoId: r.video_id as string,
    title: (r.title as string) || "",
    artist: (r.artist as string | null) ?? null,
    thumbnailUrl: (r.thumbnail_url as string | null) ?? null,
    createdAt: (r.created_at as string) ?? "",
  }));
}

/** Just the liked video ids — used to seed the client provider's heart state. */
export async function listLikedIds(userId: string): Promise<string[]> {
  const admin = createAdminClient();
  if (!admin) return [];

  const { data } = await admin
    .from("liked_tracks")
    .select("video_id")
    .eq("user_id", userId);

  return (data ?? []).map((r) => r.video_id as string);
}

/** Songs any of these people never want to hear. */
export async function listDislikedIds(...userIds: string[]): Promise<string[]> {
  const { data } = (await createAdminClient()?.from("disliked_tracks").select("video_id").in("user_id", userIds)) ?? {};
  return (data ?? []).map((r) => r.video_id as string);
}

/** Like or dislike a song (one replaces the other), or with null take either back. Safe to repeat. */
export async function mark(userId: string, track: LikeInput, as: Mark | null): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin || typeof track?.videoId !== "string" || !track.videoId) return false;
  const row = { user_id: userId, video_id: track.videoId, title: track.title || "Untitled", artist: track.artist ?? null };
  const put =
    as === "like" ? admin.from("liked_tracks").upsert({ ...row, thumbnail_url: track.thumbnailUrl ?? null }, { onConflict: "user_id,video_id", ignoreDuplicates: true })
    : as === "dislike" ? admin.from("disliked_tracks").upsert(row, { onConflict: "user_id,video_id", ignoreDuplicates: true })
    : null;
  if (put && (await put).error) return false;
  const gone = (["liked_tracks", "disliked_tracks"] as const).filter((t) => t !== (as && `${as}d_tracks`));
  const done = await Promise.all(gone.map((t) => admin.from(t).delete().eq("user_id", userId).eq("video_id", track.videoId)));
  return done.every((d) => !d.error);
}

/**
 * How many users (across the whole app, not just the caller) have liked a
 * track — `liked_tracks`' own RLS only lets a user see their own rows, so
 * this needs the service-role client, same as the leaderboard's totals.
 */
export async function countLikes(videoId: string): Promise<number> {
  const admin = createAdminClient();
  if (!admin || !videoId) return 0;

  const { count, error } = await admin
    .from("liked_tracks")
    .select("*", { count: "exact", head: true })
    .eq("video_id", videoId);
  if (error) {
    console.error("countLikes failed", videoId, error);
    return 0;
  }
  return count ?? 0;
}
