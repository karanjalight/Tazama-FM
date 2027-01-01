/**
 * The whole catalogue, ready to rank: tidy titles, genres, chart places and how
 * much each song is being played. SERVER ONLY. Shared by every listener, so
 * it's kept in memory for a few minutes instead of being read per visit.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { rowToTrack } from "@/lib/tracks";
import { inferTags, isKnownArtist } from "./tags";
import { artistKey, classify, isUploader, leadArtist, tidyTrack } from "./tidy";
import type { Song } from "./types";

const TTL = 5 * 60_000;
const PAGE = 1000;
const AT_ONCE = 4;
/** More songs than this would be slow to rank on every visit. */
const MOST = 40_000;

type Row = Parameters<typeof rowToTrack>[0] & {
  channel_id?: string | null;
  published_at?: string | null;
  view_count?: number | null;
  tags?: string[] | null;
};

/** What we've found out about an artist, from the `artists` table. */
export interface ArtistFacts {
  name: string;
  description: string | null;
  story: string | null;
  storyUrl: string | null;
  photo: string | null;
  photoPage: string | null;
  checkedAt: number;
}

export interface Catalog {
  songs: Song[];
  byId: Map<string, Song>;
  /** Region → songs in chart order, with last time's place. */
  charts: Map<string, { song: Song; rank: number; prev: number | null }[]>;
  /** Artist key → their story and photo. */
  facts: Map<string, ArtistFacts>;
}

export const EMPTY_CATALOG: Catalog = { songs: [], byId: new Map(), charts: new Map(), facts: new Map() };

/** Names YouTube itself vouches for: "Migos - Topic", "WizkidVEVO". */
function vouched(rows: Row[]): (key: string) => boolean {
  const names = new Set(rows.filter((r) => /( - topic|vevo| official)$/i.test(r.artist ?? "")).map((r) => artistKey(r.artist)));
  return (key) => isKnownArtist(key) || names.has(key);
}

/** One catalogue row, tidied and tagged. */
export function toSong(row: Row, isArtist: (key: string) => boolean = isKnownArtist): Song {
  const kind = classify(row.title, row.duration_seconds);
  const tidy = tidyTrack(row.title, row.artist, kind, isArtist);
  // "Earth, Wind & Fire" is one act; "Njerae & Nyashinski" is Njerae's song.
  const whole = artistKey(tidy.artist);
  const tags = inferTags({ title: row.title, artist: tidy.artist, channel: row.artist, genre: row.genre });
  for (const t of row.tags ?? []) if (tags.length < 3 && !tags.includes(t)) tags.push(t);
  return {
    track: { ...rowToTrack(row), ...tidy, views: row.view_count ?? null },
    kind,
    tags,
    artistKey: whole && isArtist(whole) ? whole : artistKey(leadArtist(tidy.artist ?? "")),
    reupload: isUploader(tidy.artist),
    channelId: row.channel_id ?? null,
    ownUpload: artistKey(row.artist).length > 1 && artistKey(row.artist) === artistKey(leadArtist(tidy.artist ?? "")),
    publishedAt: row.published_at ? Date.parse(row.published_at) : null,
    views: row.view_count ?? null,
    charts: {},
    heat: 0,
  };
}

async function load(): Promise<Catalog> {
  const admin = createAdminClient();
  if (!admin) return EMPTY_CATALOG;

  const rows: Row[] = [];
  // Read several pages at once: one after another, a big catalogue is slow.
  const page = (from: number) => admin.from("tracks").select("*").eq("is_playable", true).order("id").range(from, from + PAGE - 1);
  for (let from = 0; from < MOST; from += PAGE * AT_ONCE) {
    const pages = await Promise.all(Array.from({ length: AT_ONCE }, (_, i) => page(from + i * PAGE)));
    for (const { data, error } of pages) {
      if (error) console.error("catalogue read failed", error.message);
      rows.push(...((data ?? []) as Row[]));
    }
    if ((pages.at(-1)?.data?.length ?? 0) < PAGE) break;
  }
  const isArtist = vouched(rows);
  const songs = rows.map((r) => toSong(r, isArtist)).filter((s) => s.kind !== "junk");
  const byId = new Map(songs.map((s) => [s.track.youtubeId, s]));

  // Both are extras: without them the ranker falls back to views and dates.
  const [charted, popular, known] = await Promise.all([
    admin.from("music_charts").select("region, youtube_id, rank, prev_rank").order("rank").limit(1000),
    admin.rpc("music_popular", { p_limit: 400 }),
    admin.from("artists").select("*").order("checked_at", { ascending: false }).limit(1000),
  ]);
  const charts: Catalog["charts"] = new Map();
  for (const c of charted.data ?? []) {
    const song = byId.get(c.youtube_id as string);
    if (!song || song.kind !== "song") continue;
    const list = charts.get(c.region as string) ?? [];
    list.push({ song, rank: list.length + 1, prev: (c.prev_rank as number | null) ?? null });
    charts.set(c.region as string, list);
    song.charts[c.region as string] = list.length;
  }
  const heat = (popular.data ?? []) as { youtube_id: string; heat: number }[];
  const most = Math.max(...heat.map((h) => h.heat), 1);
  for (const h of heat) {
    const song = byId.get(h.youtube_id);
    if (song) song.heat = h.heat / most;
  }
  const facts = new Map(
    (known.data ?? []).map((a): [string, ArtistFacts] => [
      a.key,
      { name: a.name, description: a.description, story: a.story, storyUrl: a.story_url, photo: a.photo_url, photoPage: a.photo_page, checkedAt: Date.parse(a.checked_at) },
    ]),
  );
  return { songs, byId, charts, facts };
}

let held: { at: number; value: Catalog } | null = null;
let loading: { at: number; value: Promise<Catalog> } | null = null;

/** Read the database again now, and hold on to the result. */
export function reloadCatalog(): Promise<Catalog> {
  const job = { at: Date.now(), value: load() };
  loading = job;
  const done = () => { if (loading === job) loading = null; };
  job.value.then((value) => {
    // Don't replace a good catalogue with an empty or failed read.
    if (value.songs.length) held = { at: Date.now(), value };
    done();
  }, done);
  return job.value;
}

/** Nobody waits for a re-read: an older copy is used while a new one loads. */
export function getCatalog(): Promise<Catalog> {
  const age = held ? Date.now() - held.at : Infinity;
  if (held && age < TTL) return Promise.resolve(held.value);
  // A load can be frozen with its server between visits: don't wait on that.
  const fresh = loading && Date.now() - loading.at < 15_000 ? loading.value : reloadCatalog();
  if (held && age < 12 * TTL) {
    fresh.catch(() => {});
    return Promise.resolve(held.value);
  }
  return fresh;
}
