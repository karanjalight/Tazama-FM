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

type Row = Parameters<typeof rowToTrack>[0] & {
  channel_id?: string | null;
  published_at?: string | null;
  view_count?: number | null;
  tags?: string[] | null;
};

export interface Catalog {
  songs: Song[];
  byId: Map<string, Song>;
  /** Region → songs in chart order, with last time's place. */
  charts: Map<string, { song: Song; rank: number; prev: number | null }[]>;
}

export const EMPTY_CATALOG: Catalog = { songs: [], byId: new Map(), charts: new Map() };

/** Names YouTube itself vouches for: "Migos - Topic", "WizkidVEVO". */
function vouched(rows: Row[]): (key: string) => boolean {
  const names = new Set(rows.filter((r) => /( - topic|vevo| official)$/i.test(r.artist ?? "")).map((r) => artistKey(r.artist)));
  return (key) => isKnownArtist(key) || names.has(key);
}

/** One catalogue row, tidied and tagged. */
export function toSong(row: Row, isArtist: (key: string) => boolean = isKnownArtist): Song {
  const kind = classify(row.title, row.duration_seconds);
  const tidy = tidyTrack(row.title, row.artist, kind, isArtist);
  const tags = inferTags({ title: row.title, artist: tidy.artist, channel: row.artist, genre: row.genre });
  for (const t of row.tags ?? []) if (tags.length < 3 && !tags.includes(t)) tags.push(t);
  return {
    track: { ...rowToTrack(row), ...tidy },
    kind,
    tags,
    artistKey: artistKey(leadArtist(tidy.artist ?? "")),
    reupload: isUploader(tidy.artist),
    channelId: row.channel_id ?? null,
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
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin.from("tracks").select("*").eq("is_playable", true).order("id").range(from, from + PAGE - 1);
    if (error) {
      console.error("catalogue read failed", error.message);
      break;
    }
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE) break;
  }
  const isArtist = vouched(rows);
  const songs = rows.map((r) => toSong(r, isArtist)).filter((s) => s.kind !== "junk");
  const byId = new Map(songs.map((s) => [s.track.youtubeId, s]));

  // Both are extras: without them the ranker falls back to views and dates.
  const [charted, popular] = await Promise.all([
    admin.from("music_charts").select("region, youtube_id, rank, prev_rank").order("rank").limit(1000),
    admin.rpc("music_popular", { p_limit: 400 }),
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
  return { songs, byId, charts };
}

let held: { at: number; value: Promise<Catalog> } | null = null;

export function getCatalog(): Promise<Catalog> {
  if (!held || Date.now() - held.at > TTL) {
    const entry = { at: Date.now(), value: load() };
    held = entry;
    entry.value.then(
      // Don't hold on to an empty or failed read.
      (c) => { if (c.songs.length === 0 && held === entry) held = null; },
      () => { if (held === entry) held = null; },
    );
  }
  return held.value;
}

/** Read again next time, after new songs were added. */
export function forgetCatalog(): void {
  held = null;
}
