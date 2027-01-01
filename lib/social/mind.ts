/** Reads someone's listening into a Mind, and keeps it. SERVER ONLY. */
import { genreCacheKey } from "@/lib/genres";
import { artistIndex } from "@/lib/music/artist-index";
import { getCatalog, type Catalog } from "@/lib/music/catalog";
import { inferTags } from "@/lib/music/tags";
import { artistKey, leadArtist, tidyTrack } from "@/lib/music/tidy";
import { createAdminClient } from "@/lib/supabase/admin";
import { mindFromPicks, type Mind } from "./character";
import { readSong } from "./song";
import type { Song } from "./types";

const DAY = 86_400_000;
const STALE = 3 * 3_600_000;
/** Most listeners are in East Africa; nights are counted on their clock. */
const EAT = 3 * 3_600_000;

interface Play { youtube_id: string; title: string; artist: string | null; played_at: string; good: boolean }
export interface Heard extends Play { artistKey: string; artistName: string; tags: string[]; publishedAt: number | null }

async function plays(userId: string, limit = 800): Promise<Play[]> {
  const { data } = (await createAdminClient()?.from("listens").select("youtube_id, title, artist, played_at, good").eq("user_id", userId)
    .gte("played_at", new Date(Date.now() - 180 * DAY).toISOString()).order("played_at", { ascending: false }).limit(limit)) ?? {};
  return (data ?? []) as Play[];
}

function place(catalog: Catalog, p: Play): Heard {
  const song = catalog.byId.get(p.youtube_id);
  const tidy = tidyTrack(p.title, p.artist);
  const name = song?.track.artist ?? tidy.artist ?? "";
  const lead = leadArtist(name);
  return {
    ...p,
    artistKey: song?.artistKey ?? artistKey(lead),
    artistName: lead,
    tags: song?.tags ?? inferTags({ title: p.title, artist: tidy.artist, channel: p.artist }),
    publishedAt: song?.publishedAt ?? null,
  };
}

const share = (list: Heard[], test: (h: Heard) => boolean) => (list.length ? list.filter(test).length / list.length : 0);

/** Pure: what these plays and picks add up to. */
export function readMind(heard: Heard[], picks: string[], now = Date.now()): Mind {
  const good = heard.filter((h) => h.good);
  const genres = new Map(picks.map((g): [string, number] => [genreCacheKey(g), 4]));
  const artists = new Map<string, { name: string; n: number }>();
  for (const h of good) {
    const fade = 0.5 ** ((now - Date.parse(h.played_at)) / (45 * DAY));
    h.tags.slice(0, 2).forEach((g, i) => genres.set(g, (genres.get(g) ?? 0) + fade / (i + 1)));
    if (!h.artistKey) continue;
    const a = artists.get(h.artistKey) ?? { name: h.artistName, n: 0 };
    artists.set(h.artistKey, { ...a, n: a.n + 1 });
  }
  const top = Math.max(1, ...genres.values());
  const ranked = [...artists].sort((a, b) => b[1].n - a[1].n);
  const enough = good.length >= 10;
  const dated = good.filter((h) => h.publishedAt !== null);
  return {
    genres: [...genres].map(([g, w]): [string, number] => [g, Math.round((w / top) * 100) / 100]).sort((a, b) => b[1] - a[1]).slice(0, 12),
    artists: ranked.slice(0, 15).map(([key, a]): [string, string, number] => [key, a.name, Math.round((a.n / good.length) * 100) / 100]),
    plays: good.length,
    night: enough ? share(good, (h) => { const t = new Date(Date.parse(h.played_at) + EAT).getUTCHours(); return t >= 21 || t < 5; }) : null,
    discovery: enough ? new Set(good.map((h) => h.youtube_id)).size / good.length : null,
    loyalty: enough ? ranked.slice(0, 3).reduce((n, [, a]) => n + a.n, 0) / good.length : null,
    throwback: dated.length >= 10 ? share(dated, (h) => now - h.publishedAt! > 6 * 365 * DAY) : null,
    fresh: dated.length >= 10 ? share(dated, (h) => now - h.publishedAt! < 120 * DAY) : null,
  };
}

/** Work out and save a Mind, unless the saved one is recent. */
export async function refreshMind(userId: string, picks: string[], open: boolean, savedAt: string | null): Promise<void> {
  if (savedAt && Date.now() - Date.parse(savedAt) < STALE) return;
  const admin = createAdminClient();
  if (!admin) return;
  let mind = mindFromPicks(picks.map(genreCacheKey));
  // Private listening stays private: only the sign-up picks show.
  if (open) {
    const [catalog, list] = await Promise.all([getCatalog(), plays(userId)]);
    if (list.length) mind = readMind(list.map((p) => place(catalog, p)), picks);
  }
  const { error } = await admin.from("music_characters").upsert({ user_id: userId, data: mind, computed_at: new Date().toISOString() });
  if (error && error.code !== "23503") console.error("saving a character failed", error.message);
}

export interface Listening {
  repeat: (Song & { times: number })[];
  recent: (Song & { at: string })[];
  artists: { key: string; name: string; slug: string | null; image: string | null; times: number }[];
  streak: number;
  songs: number;
}

/** The music side of a profile: on repeat, lately, favourite artists. */
export async function getListening(userId: string): Promise<Listening> {
  const [catalog, list] = await Promise.all([getCatalog(), plays(userId)]);
  const heard = list.map((p) => place(catalog, p));
  const byId = new Map<string, { h: Heard; n: number }>();
  const month = Date.now() - 30 * DAY;
  for (const h of heard) {
    if (!h.good || Date.parse(h.played_at) < month) continue;
    byId.set(h.youtube_id, { h: byId.get(h.youtube_id)?.h ?? h, n: (byId.get(h.youtube_id)?.n ?? 0) + 1 });
  }
  const song = (h: Heard): Song => readSong({ youtubeId: h.youtube_id, title: catalog.byId.get(h.youtube_id)?.track.title ?? h.title, artist: catalog.byId.get(h.youtube_id)?.track.artist ?? h.artist })!;
  const valid = (h: Heard) => readSong({ youtubeId: h.youtube_id }) !== null;
  const index = artistIndex(catalog);
  const artists = new Map<string, { name: string; n: number }>();
  for (const h of heard) if (h.good && h.artistKey) artists.set(h.artistKey, { name: h.artistName, n: (artists.get(h.artistKey)?.n ?? 0) + 1 });
  const seen = new Set<string>();
  const days = [...new Set(heard.map((h) => Math.floor((Date.parse(h.played_at) + EAT) / DAY)))].sort((a, b) => b - a);
  const today = Math.floor((Date.now() + EAT) / DAY);
  let streak = 0;
  // A streak is still alive until the end of the day after the last play.
  if (days.length && days[0] >= today - 1) while (days[streak] === days[0] - streak) streak++;
  return {
    repeat: [...byId.values()].filter((x) => x.n > 1 && valid(x.h)).sort((a, b) => b.n - a.n).slice(0, 10).map(({ h, n }) => ({ ...song(h), times: n })),
    recent: heard.filter((h) => valid(h) && !seen.has(h.youtube_id) && seen.add(h.youtube_id)).slice(0, 24).map((h) => ({ ...song(h), at: h.played_at })),
    artists: [...artists].sort((a, b) => b[1].n - a[1].n).slice(0, 12).map(([key, a]) => {
      const known = index.byKey.get(key);
      const listed = known && index.bySlug.get(known.slug) ? known : undefined;
      return { key, name: listed?.name ?? a.name, slug: listed?.slug ?? null, image: listed?.image ?? null, times: a.n };
    }),
    streak,
    songs: new Set(heard.map((h) => h.youtube_id)).size,
  };
}
