import type { Song } from "./types";

const ID = /^[\w-]{11}$/;
export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

/** A song from the browser or the database, or null. The picture always comes from the id, never from what was sent. */
export function readSong(raw: unknown): Song | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r.youtubeId !== "string" || !ID.test(r.youtubeId)) return null;
  return {
    youtubeId: r.youtubeId,
    title: (typeof r.title === "string" && r.title.trim().slice(0, 200)) || "Untitled",
    artist: typeof r.artist === "string" && r.artist.trim() ? r.artist.trim().slice(0, 120) : null,
    thumbnailUrl: `https://i.ytimg.com/vi/${r.youtubeId}/hqdefault.jpg`,
  };
}

/** What the player wants. */
export const toTrack = (s: Song) => ({ id: s.youtubeId, ...s, genre: "", isPlayable: true });
