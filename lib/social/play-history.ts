/**
 * Play-history data layer. SERVER ONLY. Writes via the service-role client —
 * same pattern as lib/likes/store.ts. One row per track-start.
 */
import { createAdminClient } from "@/lib/supabase/admin";

export type ActivitySource = "dashboard" | "room" | "chat";

export interface PlayInput {
  youtubeId: string;
  title: string;
  artist: string | null;
  thumbnailUrl: string | null;
}

/** Log a track-start for a user. Returns the play's id, or null if it didn't save. */
export async function logPlay(
  userId: string,
  track: PlayInput,
  source: ActivitySource,
): Promise<string | null> {
  const admin = createAdminClient();
  if (!admin || !userId || !track.youtubeId) return null;

  const { data } = await admin.from("play_history").insert({
    user_id: userId,
    youtube_id: track.youtubeId,
    title: track.title || "Untitled",
    artist: track.artist,
    thumbnail_url: track.thumbnailUrl,
    source,
  }).select("id").single();
  return (data?.id as string | undefined) ?? null;
}

/** How much of a play was really heard. Only the listener's own plays. */
export async function finishPlay(userId: string, playId: string, listened: number, length: number): Promise<void> {
  await createAdminClient()
    ?.from("play_history")
    .update({ listened_seconds: listened, track_seconds: length || null })
    .eq("id", playId)
    .eq("user_id", userId);
}
