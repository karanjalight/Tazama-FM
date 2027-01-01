import { after, NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { genreLabel, searchGenres } from "@/lib/genres";
import { toCard } from "@/lib/music/artists";
import { getCatalog, toSong } from "@/lib/music/catalog";
import { findArtists, findSongs } from "@/lib/music/find";
import { pick, popularity } from "@/lib/music/rank";
import { keepFound } from "@/lib/music/refresh";
import type { Song } from "@/lib/music/types";
import { searchRooms } from "@/lib/rooms/queries";
import type { Track } from "@/lib/tracks";
import { refreshSearch, savedSearch, type YouTubeTrack } from "@/lib/youtube/search";

// Room to save what was found after the answer has gone out.
export const maxDuration = 60;

const MOST = 60;

/**
 * Dashboard search, in two steps.
 *
 *   POST { q }             our own songs, artists and rooms: instant, no quota
 *   POST { q, deep: true } the same, plus YouTube's answer
 *
 * `complete` is false when a deep search would add something. What YouTube
 * finds is saved, so the next person gets it in the first step.
 */
export async function POST(request: Request) {
  const viewer = await getCurrentProfile();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { q?: unknown; deep?: unknown; keep?: unknown } | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  const query = typeof body.q === "string" ? body.q.trim().slice(0, 120) : "";
  if (query.length < 2) return NextResponse.json({ tracks: [], artists: [], rooms: [], genres: [], related: [], complete: true });

  const [held, rooms, saved] = await Promise.all([getCatalog(), searchRooms(query, viewer.id).catch(() => []), savedSearch(query)]);

  let catalog = held;
  let hits: YouTubeTrack[] = saved?.hits ?? [];
  let complete = !!saved || !process.env.YOUTUBE_API_KEY;
  let error: string | undefined;
  if (!saved && body.deep === true && !complete) {
    complete = true;
    try {
      hits = await refreshSearch(query, "waiting");
      // Someone looking for an artist needs the songs filed before we can answer.
      if (body.keep === true) {
        await keepFound(hits);
        catalog = await getCatalog();
      } else after(() => keepFound(hits));
    } catch (e) {
      console.error("youtube search failed", e instanceof Error ? e.message : e);
      error = "Showing songs already on Tazama. More will be back soon.";
    }
  } else if (saved?.stale) {
    // Show the saved answer now and fetch a new one behind it.
    after(async () => keepFound(await refreshSearch(query, "background").catch(() => [])));
  }

  const own = findSongs(catalog, query, MOST);
  const found = hits
    .map((h) => catalog.byId.get(h.youtubeId) ?? toSong({ id: h.youtubeId, youtube_id: h.youtubeId, title: h.title, artist: h.artist, genre: "search", thumbnail_url: h.thumbnailUrl, is_playable: true, duration_seconds: null }))
    .filter((s) => s.kind !== "junk");
  // Our best three lead, then take turns, so a good YouTube match isn't buried.
  const merged: Song[] = own.slice(0, 3);
  for (let i = 0; i < Math.max(own.length, found.length); i++) merged.push(...[found[i], own[i + 3]].filter((s): s is Song => !!s));
  const seen = new Set<string>();
  const unique = merged.filter((s) => !seen.has(s.track.youtubeId) && seen.add(s.track.youtubeId));
  // Hour-long DJ mixes go last, unless that's what was asked for.
  const mixes = /\b(dj|mix|mixtape|set)\b/i.test(query) ? [] : unique.filter((s) => s.kind === "mix");
  const songs = [...unique.filter((s) => !mixes.includes(s)), ...mixes].slice(0, MOST);

  const artists = findArtists(catalog, query);
  // More to play once the exact matches run out.
  const near = new Set([...(artists[0]?.tags.slice(0, 2) ?? []), ...songs.slice(0, 5).flatMap((s) => s.tags.slice(0, 1))]);
  const related = pick(
    catalog.songs.filter((s) => s.kind === "song" && !seen.has(s.track.youtubeId) && s.tags.slice(0, 2).some((t) => near.has(t)))
      .map((song) => ({ song, score: popularity(song) + Math.random() * 0.6 })).sort((a, b) => b.score - a.score),
    24, 1,
  );

  return NextResponse.json({
    tracks: songs.map((s): Track => s.track),
    artists: artists.map(toCard),
    rooms,
    genres: searchGenres(query, 6).map((g) => ({ value: g.value, label: genreLabel(g.value) })),
    related: related.map((s) => s.track),
    complete,
    error,
  });
}
