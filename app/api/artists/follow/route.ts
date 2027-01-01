import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { artistIndex } from "@/lib/music/artist-index";
import { setFollow } from "@/lib/music/artists";
import { getCatalog } from "@/lib/music/catalog";

/** POST { slug, follow }: follow or unfollow an artist. */
export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { slug?: unknown; follow?: unknown } | null;
  if (typeof body?.slug !== "string" || typeof body.follow !== "boolean") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const artist = artistIndex(await getCatalog()).bySlug.get(body.slug);
  if (!artist) return NextResponse.json({ error: "We don’t know that artist yet." }, { status: 404 });
  const ok = await setFollow(profile.id, artist, body.follow);
  return NextResponse.json({ following: ok ? body.follow : !body.follow }, { status: ok ? 200 : 500 });
}
