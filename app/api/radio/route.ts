import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { DEFAULT_GENRES } from "@/lib/genres";
import { chartRegion, radio } from "@/lib/music/home";
import { getListener } from "@/lib/music/listener";

/**
 * Endless radio for the player.
 *
 *   POST { exclude?: string[], current?: string } → { tracks: Track[] }
 *
 * `current` is the song playing now: what comes next stays close to it and to
 * the listener's taste. `exclude` is everything already in the queue.
 */
export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { exclude?: unknown; current?: unknown } | null;
  const exclude = Array.isArray(body?.exclude) ? body.exclude.filter((x): x is string => typeof x === "string") : [];
  const current = typeof body?.current === "string" ? body.current : null;

  const genres = profile.genrePreferences.length ? profile.genrePreferences : DEFAULT_GENRES;
  const me = await getListener(profile.id, genres, {
    region: chartRegion(request.headers.get("x-vercel-ip-country")),
    seed: crypto.randomUUID(),
  });
  return NextResponse.json({ tracks: radio(me, current, exclude) });
}
