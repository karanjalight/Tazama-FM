"use server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { logPlay, type ActivitySource, type PlayInput } from "@/lib/social/play-history";
import { blockUser, unblockUser } from "@/lib/social/blocks";
import { isUuid } from "@/lib/social/song";
import { onTrackPlayed } from "@/lib/gamification/store";

/** Log the signed-in user's track-start. Returns the play's id; null when signed out. */
export async function logPlayAction(
  track: PlayInput,
  source: ActivitySource,
): Promise<string | null> {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const id = await logPlay(profile.id, track, source);
  await onTrackPlayed(profile.id, track.youtubeId);
  return id;
}

export async function blockUserAction(blockedId: string): Promise<{ ok: boolean }> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false };
  return { ok: isUuid(blockedId) && (await blockUser(profile.id, blockedId)) };
}

export async function unblockUserAction(blockedId: string): Promise<{ ok: boolean }> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false };
  return { ok: await unblockUser(profile.id, blockedId) };
}
