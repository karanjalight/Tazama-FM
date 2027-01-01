/**
 * Keeps new music arriving. Runs after a page has been sent, so nobody waits
 * for it. Each job is claimed in the database first, so a busy day costs no
 * more YouTube quota than a quiet one. SERVER ONLY, best effort.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { genreCacheKey, genreLabel } from "@/lib/genres";
import { fetchLatestUploads, fetchMusicChart, fetchVideos, searchMusicIds, type VideoFacts } from "@/lib/youtube/videos";
import { forgetCatalog, getCatalog } from "./catalog";
import { inferTags, isKnownArtist } from "./tags";
import { artistKey, classify, tidyTrack } from "./tidy";

const HOUR = 3600;
const DAY = 86_400_000;
export const CHART_REGIONS = ["KE", "TZ", "UG", "NG", "ZA", "US", "GB"];
/** Songs in a genre below which a new listener would see the same few. */
const THIN = 15;

async function claim(key: string, seconds: number): Promise<boolean> {
  const { data } = (await createAdminClient()?.rpc("claim_refresh", { p_key: key, p_seconds: seconds })) ?? {};
  return data === true;
}

const tagsOf = (v: VideoFacts, genre?: string) => {
  const tidy = tidyTrack(v.title, v.channel, "song", isKnownArtist);
  return inferTags({ title: v.title, artist: tidy.artist, channel: v.channel, genre, keywords: v.keywords, topics: v.topics });
};

/** Add songs to the catalogue and record what YouTube says about them. */
async function save(videos: VideoFacts[], genre?: string, songsOnly = true): Promise<number> {
  const admin = createAdminClient();
  const keep = videos.filter((v) => v.playable && (songsOnly ? classify(v.title, v.seconds) === "song" : classify(v.title, v.seconds) !== "junk"));
  if (!admin || keep.length === 0) return 0;
  const { error } = await admin.from("tracks").upsert(
    keep.map((v) => ({
      youtube_id: v.youtubeId,
      title: v.title,
      artist: v.channel,
      genre: genre ?? tagsOf(v)[0] ?? "charts",
      thumbnail_url: v.thumbnailUrl,
      is_playable: true,
      duration_seconds: v.seconds,
    })),
    { onConflict: "youtube_id", ignoreDuplicates: true },
  );
  if (error) {
    console.error("saving songs failed", error.message);
    return 0;
  }
  await saveFacts(keep, genre);
  return keep.length;
}

async function saveFacts(videos: VideoFacts[], genre?: string, missing: string[] = []): Promise<void> {
  const rows = [
    ...videos.map((v) => ({
      youtube_id: v.youtubeId,
      published_at: v.publishedAt,
      view_count: v.views,
      channel_id: v.channelId,
      duration_seconds: v.seconds,
      tags: tagsOf(v, genre),
      playable: v.playable,
    })),
    ...missing.map((id) => ({ youtube_id: id, playable: false })),
  ];
  if (rows.length) await createAdminClient()?.rpc("save_track_stats", { p_rows: rows });
}

async function charts(): Promise<boolean> {
  if (!(await claim("charts", 6 * HOUR))) return false;
  await Promise.all(
    CHART_REGIONS.map(async (region) => {
      const list = await fetchMusicChart(region);
      if (!(await save(list))) return;
      const ids = list.filter((v) => v.playable && classify(v.title, v.seconds) === "song").map((v) => v.youtubeId);
      await createAdminClient()?.rpc("save_chart", { p_region: region, p_ids: ids });
    }),
  );
  return true;
}

/** Dates, views and lengths for songs we know least, or least recently, about. */
async function stats(): Promise<boolean> {
  if (!(await claim("stats", HOUR))) return false;
  const admin = createAdminClient();
  await admin?.rpc("absorb_played_tracks");
  const { data } = (await admin?.from("tracks").select("youtube_id, genre").eq("is_playable", true).order("stats_at", { nullsFirst: true }).limit(500)) ?? {};
  const genres = new Map((data ?? []).map((r) => [r.youtube_id as string, r.genre as string]));
  const { found, missing } = await fetchVideos([...genres.keys()]);
  const byGenre = new Map<string, VideoFacts[]>();
  for (const v of found) {
    const g = genres.get(v.youtubeId) ?? "";
    byGenre.set(g, [...(byGenre.get(g) ?? []), v]);
  }
  await Promise.all([...byGenre].map(([g, list]) => saveFacts(list, g)));
  await saveFacts([], undefined, missing);
  return found.length > 0;
}

/** The latest from artists this listener loves, straight from their channels. */
async function releases(channelIds: string[]): Promise<boolean> {
  let added = false;
  for (const id of channelIds.slice(0, 6)) {
    if (!(await claim(`artist:${id}`, 48 * HOUR))) continue;
    const uploads = await fetchLatestUploads(id);
    const { byId } = await getCatalog();
    const fresh = uploads.filter((v) => !byId.has(v));
    if (fresh.length) added = (await save((await fetchVideos(fresh)).found)) > 0 || added;
  }
  return added;
}

/** New songs in one of this listener's genres. Searches cost 100 units each. */
async function newInGenres(genres: string[]): Promise<boolean> {
  for (const g of genres.slice(0, 5)) {
    if (!(await claim(`genre:${g}`, 72 * HOUR))) continue;
    // At most one search every 30 minutes across all of Tazama.
    if (!(await claim("search", HOUR / 2))) return false;
    const ids = await searchMusicIds(`${genreLabel(g)} new song official video`, new Date(Date.now() - 45 * DAY));
    return (await save((await fetchVideos(ids)).found, g)) > 0;
  }
  return false;
}

export interface RefreshFor {
  genres: string[];
  channelIds: string[];
}

/** Everything that's due. Safe to call on every visit. */
export async function refreshMusic(who: RefreshFor): Promise<void> {
  try {
    if (!process.env.YOUTUBE_API_KEY) return;
    const changed = [await charts(), ...(await Promise.all([stats(), releases(who.channelIds), newInGenres(who.genres)]))];
    if (changed.some(Boolean)) forgetCatalog();
  } catch (e) {
    console.error("music refresh failed", e);
  }
}

/**
 * Someone picked a sound we barely have: fetch it now, while they wait a
 * moment, rather than greet them with somebody else's music.
 */
export async function fillThinGenres(genres: string[]): Promise<boolean> {
  if (!process.env.YOUTUBE_API_KEY) return false;
  const { songs } = await getCatalog();
  const thin = genres.map(genreCacheKey).filter((g) => songs.filter((s) => s.kind === "song" && s.tags.includes(g)).length < THIN);
  const filled = await Promise.all(
    thin.slice(0, 3).map(async (g) => {
      if (!(await claim(`fill:${g}`, 7 * 24 * HOUR))) return 0;
      const ids = await searchMusicIds(`best ${genreLabel(g)} songs official video`);
      return save((await fetchVideos(ids)).found, g);
    }),
  );
  if (!filled.some(Boolean)) return false;
  forgetCatalog();
  return true;
}

/** The artist's own channel, not a label's or a lyrics page. */
export function ownChannel(channel: string | null, artist: string): boolean {
  return artistKey(channel) === artist;
}
