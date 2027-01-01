import { createAdminClient } from "@/lib/supabase/admin";
import { genreQuery } from "@/lib/genres";
import { noteRefusal, spend, type Need } from "@/lib/youtube/budget";

/** A raw search hit mapped to the fields we persist. */
export interface YouTubeTrack {
  youtubeId: string;
  title: string;
  artist: string | null;
  thumbnailUrl: string | null;
}

const SEARCH_URL = "https://www.googleapis.com/youtube/v3/search";

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: Record<string, { url?: string } | undefined>;
  };
}

/** YouTube returns HTML-escaped titles ("Burna Boy &amp; ..."). Undo the common ones. */
function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function pickThumbnail(snippet: YouTubeSearchItem["snippet"]): string | null {
  const t = snippet?.thumbnails;
  return t?.high?.url ?? t?.medium?.url ?? t?.default?.url ?? null;
}

/**
 * Search YouTube for embeddable music videos in a genre. **SERVER ONLY** — reads
 * `YOUTUBE_API_KEY`, which must never reach the browser.
 *
 * Constrained to `videoEmbeddable=true`, so every result is safe to mark
 * `is_playable`. Throws on a missing key or a non-OK response so the caller can
 * surface a clear error.
 */
export async function searchGenreTracks(
  genreValue: string,
  max: number,
): Promise<YouTubeTrack[]> {
  // Resolve the query for ANY catalog slug (curated, native, or room tag) and
  // bias toward the genre's most-watched videos ("most featured/viewed" first).
  return searchTracks(genreQuery(genreValue), max, { order: "viewCount" });
}

export interface SearchOptions {
  /** YouTube result ordering. Default "relevance"; "viewCount" for popularity. */
  order?: "relevance" | "viewCount" | "date";
}

/** After this a saved answer is still shown, but a new one is fetched behind it. */
const FRESH_MS = 3 * 86_400_000;

const cacheKey = (query: string, order: string) =>
  `${order === "relevance" ? "" : `${order}:`}${query.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim()}`.slice(0, 200);

/** A saved answer to this search, or null. Never calls YouTube. */
export async function savedSearch(query: string, order = "relevance"): Promise<{ hits: YouTubeTrack[]; stale: boolean } | null> {
  const { data } = (await createAdminClient()?.from("search_cache").select("hits, fetched_at").eq("query", cacheKey(query, order)).maybeSingle()) ?? {};
  if (!data) return null;
  return { hits: data.hits as YouTubeTrack[], stale: Date.now() - Date.parse(data.fetched_at as string) > FRESH_MS };
}

/**
 * Free-text YouTube music search. **SERVER ONLY**. Answers are saved in
 * `search_cache`, so each search costs quota once, whoever asks and from
 * wherever (dashboard, rooms, business playlists, concierge). An old answer is
 * used when today's quota has run out. Every hit is embeddable.
 */
export async function searchTracks(query: string, max: number, opts: SearchOptions = {}): Promise<YouTubeTrack[]> {
  const order = opts.order ?? "relevance";
  const saved = await savedSearch(query, order);
  if (saved && !saved.stale) return saved.hits.slice(0, max);
  try {
    return (await refreshSearch(query, "waiting", order)).slice(0, max);
  } catch (e) {
    if (saved) return saved.hits.slice(0, max);
    throw e;
  }
}

/** Ask YouTube, whatever is saved, and save the answer. Costs 100 units. */
export async function refreshSearch(query: string, need: Need, order = "relevance"): Promise<YouTubeTrack[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error("YOUTUBE_API_KEY is not configured.");
  if (!(await spend(100, need))) throw new Error("YouTube search is resting until tomorrow.");

  const params = new URLSearchParams({
    key: apiKey,
    part: "snippet",
    q: query,
    type: "video",
    order,
    videoEmbeddable: "true",
    videoSyndicated: "true",
    videoCategoryId: "10", // Music
    regionCode: "KE",
    safeSearch: "moderate",
    maxResults: "50", // the same price as one
  });
  const res = await fetch(`${SEARCH_URL}?${params.toString()}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    await noteRefusal(res.status, body);
    throw new Error(`YouTube search failed (${res.status}): ${body.slice(0, 300)}`);
  }

  const out: YouTubeTrack[] = [];
  const seen = new Set<string>();
  for (const item of ((await res.json()) as { items?: YouTubeSearchItem[] }).items ?? []) {
    const id = item.id?.videoId;
    const rawTitle = item.snippet?.title;
    if (!id || !rawTitle || seen.has(id)) continue;
    seen.add(id);
    out.push({
      youtubeId: id,
      title: decodeEntities(rawTitle),
      artist: item.snippet?.channelTitle ? decodeEntities(item.snippet.channelTitle) : null,
      thumbnailUrl: pickThumbnail(item.snippet),
    });
  }
  const { error } = (await createAdminClient()?.from("search_cache").upsert({ query: cacheKey(query, order), hits: out, fetched_at: new Date().toISOString() })) ?? {};
  if (error) console.error("saving a search failed", error.message);
  return out;
}
