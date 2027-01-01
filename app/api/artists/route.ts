import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { exploreArtists, toCard } from "@/lib/music/artists";
import { getCatalog } from "@/lib/music/catalog";
import { findArtists } from "@/lib/music/find";

/** GET ?q= searches artists; ?genre=&seed=&page= pages through them. */
export async function GET(request: Request) {
  if (!(await getCurrentProfile())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const p = new URL(request.url).searchParams;
  const catalog = await getCatalog();
  const q = p.get("q")?.trim().slice(0, 120);
  if (q) return NextResponse.json({ artists: findArtists(catalog, q, 30).map(toCard), more: false });
  const page = Math.min(200, Math.max(0, Number.parseInt(p.get("page") ?? "0", 10) || 0));
  return NextResponse.json(exploreArtists(catalog, { genre: p.get("genre") ?? undefined, seed: (p.get("seed") ?? "").slice(0, 40), page }));
}
