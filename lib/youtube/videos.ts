/** Full details for videos, and the two cheap ways to find new ones. SERVER ONLY. */
import { noteRefusal, spend, type Need } from "@/lib/youtube/budget";
import { parseIsoDurationSeconds } from "@/lib/youtube/durations";

const API = "https://www.googleapis.com/youtube/v3/";

export interface VideoFacts {
  youtubeId: string;
  title: string;
  channel: string | null;
  channelId: string | null;
  thumbnailUrl: string | null;
  publishedAt: string | null;
  views: number | null;
  seconds: number | null;
  keywords: string[];
  topics: string[];
  playable: boolean;
}

interface Item {
  id?: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    channelId?: string;
    publishedAt?: string;
    tags?: string[];
    liveBroadcastContent?: string;
    thumbnails?: Record<string, { url?: string } | undefined>;
  };
  contentDetails?: { duration?: string; videoId?: string; regionRestriction?: { allowed?: string[]; blocked?: string[] } };
  statistics?: { viewCount?: string };
  status?: { embeddable?: boolean };
  topicDetails?: { topicCategories?: string[] };
}

async function call(path: string, params: Record<string, string>, units = 1, need: Need = "cheap"): Promise<Item[] | null> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key || !(await spend(units, need))) return null;
  try {
    const res = await fetch(`${API}${path}?${new URLSearchParams({ key, ...params })}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.warn(`[youtube] ${path} ${res.status}`, body.slice(0, 200));
      await noteRefusal(res.status, body);
      return null;
    }
    return ((await res.json()) as { items?: Item[] }).items ?? [];
  } catch (e) {
    console.warn(`[youtube] ${path}`, e instanceof Error ? e.message : e);
    return null;
  }
}

const PARTS = "snippet,contentDetails,statistics,status,topicDetails";
const HOME = "KE";

function toFacts(v: Item): VideoFacts | null {
  if (!v.id || !v.snippet?.title) return null;
  const t = v.snippet.thumbnails;
  const limits = v.contentDetails?.regionRestriction;
  const open = (!limits?.blocked || !limits.blocked.includes(HOME)) && (!limits?.allowed || limits.allowed.includes(HOME));
  const views = Number(v.statistics?.viewCount);
  return {
    youtubeId: v.id,
    title: v.snippet.title,
    channel: v.snippet.channelTitle ?? null,
    channelId: v.snippet.channelId ?? null,
    thumbnailUrl: t?.high?.url ?? t?.medium?.url ?? t?.default?.url ?? null,
    publishedAt: v.snippet.publishedAt ?? null,
    views: v.statistics?.viewCount && Number.isFinite(views) ? views : null,
    seconds: v.contentDetails?.duration ? parseIsoDurationSeconds(v.contentDetails.duration) : null,
    keywords: v.snippet.tags ?? [],
    topics: v.topicDetails?.topicCategories ?? [],
    playable: v.status?.embeddable !== false && open && (v.snippet.liveBroadcastContent ?? "none") === "none",
  };
}

const facts = (items: Item[] | null) => (items ?? []).map(toFacts).filter((v): v is VideoFacts => v !== null);

/** The most popular music videos in a country right now. Costs 1 unit. */
export async function fetchMusicChart(region: string): Promise<VideoFacts[]> {
  return facts(await call("videos", { part: PARTS, chart: "mostPopular", videoCategoryId: "10", regionCode: region, maxResults: "50" }));
}

/**
 * Details for any number of videos, 1 unit per 50. `missing` are videos YouTube
 * no longer has; a failed call reports nothing missing.
 */
export async function fetchVideos(ids: string[]): Promise<{ found: VideoFacts[]; missing: string[] }> {
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += 50) batches.push(ids.slice(i, i + 50));
  const done = await Promise.all(batches.map(async (b) => ({ b, items: await call("videos", { part: PARTS, id: b.join(","), maxResults: "50" }) })));
  const found: VideoFacts[] = [];
  const missing: string[] = [];
  for (const { b, items } of done) {
    if (!items) continue;
    const got = facts(items);
    found.push(...got);
    const seen = new Set(got.map((v) => v.youtubeId));
    missing.push(...b.filter((id) => !seen.has(id)));
  }
  return { found, missing };
}

/** A channel's latest uploads (every channel has an uploads list). 1 unit. */
export async function fetchLatestUploads(channelId: string, max = 12): Promise<string[]> {
  if (!/^UC[\w-]{22}$/.test(channelId)) return [];
  const items = await call("playlistItems", { part: "contentDetails", playlistId: `UU${channelId.slice(2)}`, maxResults: String(max) });
  return (items ?? []).flatMap((i) => i.contentDetails?.videoId ?? []);
}

/** Ids of music videos for a search. Costs 100 units, so use sparingly. */
export async function searchMusicIds(query: string, need: Need, publishedAfter?: Date): Promise<string[]> {
  const items = (await call("search", {
    part: "id",
    q: query,
    type: "video",
    order: publishedAfter ? "viewCount" : "relevance",
    videoEmbeddable: "true",
    videoSyndicated: "true",
    videoCategoryId: "10",
    regionCode: HOME,
    safeSearch: "moderate",
    maxResults: "50",
    ...(publishedAfter ? { publishedAfter: publishedAfter.toISOString() } : {}),
  }, 100, need)) as unknown as { id?: { videoId?: string } }[] | null;
  return (items ?? []).flatMap((i) => i.id?.videoId ?? []);
}
