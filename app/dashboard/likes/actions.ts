"use server";

/**
 * Likes and dislikes. Server Functions are reachable by direct POST, so this
 * re-checks the signed-in user; the store enforces ownership against the
 * service-role client.
 */
import { getCurrentProfile } from "@/lib/auth/profile";
import * as store from "@/lib/likes/store";
import type { LikeInput, Mark } from "@/lib/likes/types";

export async function markTrack(track: LikeInput, as: Mark | null): Promise<{ ok: boolean }> {
  const profile = await getCurrentProfile();
  if (!profile || (as !== null && as !== "like" && as !== "dislike")) return { ok: false };
  return { ok: await store.mark(profile.id, track, as) };
}
