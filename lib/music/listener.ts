/** One listener's taste, read from everything they've done. SERVER ONLY. */
import { createAdminClient } from "@/lib/supabase/admin";
import { genreCacheKey, genreFamily } from "@/lib/genres";
import { artistIndex } from "./artist-index";
import { getCatalog, type Catalog } from "./catalog";
import { buildTaste, type RankContext } from "./rank";
import { inferTags } from "./tags";
import { artistKey, leadArtist, tidyTrack } from "./tidy";
import type { Signal } from "./types";

const DAY = 86_400_000;

interface Listen {
  youtube_id: string;
  title: string;
  artist: string | null;
  played_at: string;
  listened_seconds: number | null;
  track_seconds: number | null;
  gap_seconds: number | null;
  good: boolean;
}

/** Finishing a song says more than starting one; a quick skip says "no". */
function weigh(l: Listen): number {
  if (l.listened_seconds !== null && l.track_seconds) {
    const part = l.listened_seconds / l.track_seconds;
    if (part >= 0.8) return 1.4;
    if (l.good) return 1;
    return l.listened_seconds < 5 ? -0.35 : -0.7;
  }
  if (l.good) return 1;
  // Under five seconds is usually someone hunting for a song, not disliking it.
  return (l.gap_seconds ?? 99) < 5 ? -0.1 : -0.5;
}

export interface Listener extends RankContext {
  catalog: Catalog;
  /** What they played most recently, newest first. */
  recent: string[];
  /** Genres chosen at sign-up or in settings. */
  picked: string[];
  /** Keys of artists they follow, newest first. */
  follows: string[];
}

/** Keys of the artists someone follows. */
export async function getFollows(userId: string): Promise<string[]> {
  const { data } = (await createAdminClient()?.from("artist_follows").select("artist_key").eq("user_id", userId).limit(500)) ?? {};
  return (data ?? []).map((f) => f.artist_key as string);
}

export async function getListener(userId: string, picked: string[], opts: { region: string; seed: string; mood?: Set<string> }): Promise<Listener> {
  const admin = createAdminClient();
  const now = Date.now();
  const since = new Date(now - 14 * DAY).toISOString();
  const none = { data: null };

  const [catalog, listens, likes, dislikes, saved, shown, near, followed] = await Promise.all([
    getCatalog(),
    admin?.from("listens").select("youtube_id, title, artist, played_at, listened_seconds, track_seconds, gap_seconds, good").eq("user_id", userId).order("played_at", { ascending: false }).limit(1000) ?? none,
    admin?.from("liked_tracks").select("video_id, title, artist, created_at").eq("user_id", userId).limit(1000) ?? none,
    admin?.from("disliked_tracks").select("video_id, title, artist, created_at").eq("user_id", userId).limit(1000) ?? none,
    admin?.from("playlist_tracks").select("video_id, title, artist, added_at, playlists!inner(user_id)").eq("playlists.user_id", userId).limit(1000) ?? none,
    admin?.from("track_impressions").select("youtube_id, shown").eq("user_id", userId).gte("last_shown_at", since).limit(1000) ?? none,
    admin?.rpc("music_neighbours", { p_user: userId, p_limit: 300 }) ?? none,
    admin?.from("artist_follows").select("artist_key, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(500) ?? none,
  ]);

  const signal = (id: string, title: string, artist: string | null, weight: number, at: string): Signal => {
    const song = catalog.byId.get(id);
    if (song) return { youtubeId: id, artistKey: song.artistKey, tags: song.tags, weight, at: Date.parse(at) };
    const tidy = tidyTrack(title, artist);
    return { youtubeId: id, artistKey: artistKey(leadArtist(tidy.artist ?? "")), tags: inferTags({ title, artist: tidy.artist, channel: artist }), weight, at: Date.parse(at) };
  };
  const played = (listens.data ?? []) as Listen[];
  const follows = (followed.data ?? []) as { artist_key: string; created_at: string }[];
  const artists = artistIndex(catalog);
  const signals = [
    ...played.map((l) => signal(l.youtube_id, l.title, l.artist, weigh(l), l.played_at)),
    ...(likes.data ?? []).map((l) => signal(l.video_id, l.title, l.artist, 3, l.created_at)),
    // It's the song they turned down; the artist and the sound only dip a little.
    ...(dislikes.data ?? []).map((l) => signal(l.video_id, l.title, l.artist, -1, l.created_at)),
    ...(saved.data ?? []).map((l) => signal(l.video_id, l.title, l.artist, 2, l.added_at)),
    ...follows.map((f): Signal => ({ youtubeId: "", artistKey: f.artist_key, tags: artists.byKey.get(f.artist_key)?.tags ?? [], weight: 4, at: Date.parse(f.created_at) })),
  ];
  const chosen = picked.map(genreCacheKey);

  const neighbours = (near.data ?? []) as { youtube_id: string; score: number }[];
  const closest = Math.max(...neighbours.map((n) => n.score), 1e-9);
  return {
    ...opts,
    catalog,
    now,
    familyOf: genreFamily,
    taste: buildTaste(signals, chosen, genreFamily, now, (dislikes.data ?? []).map((l) => l.video_id as string)),
    neighbours: new Map(neighbours.map((n) => [n.youtube_id, n.score / closest])),
    shown: new Map((shown.data ?? []).map((s) => [s.youtube_id as string, s.shown as number])),
    recent: [...new Set(played.map((l) => l.youtube_id))],
    picked: chosen,
    follows: follows.map((f) => f.artist_key),
  };
}
