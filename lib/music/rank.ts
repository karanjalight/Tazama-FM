/**
 * The ranker. Every song gets one score: how well it fits this listener, how
 * hot it is, and how new it is, less how often they have just seen or heard it.
 * Pure and seeded, so the same inputs always give the same list. Unit tested.
 */
import type { Signal, Song } from "./types";

const DAY = 86_400_000;

export interface Taste {
  /** Genre → liking, 1 for the favourite, below 0 for what they skip. */
  genres: Map<string, number>;
  /** Genre family → liking, for sounds next door to a favourite. */
  families: Map<string, number>;
  /** Artist key → liking, 0..1 (or below 0). */
  artists: Map<string, number>;
  /** Songs they have played or saved, with the last time. */
  heard: Map<string, number>;
  /** Songs they moved on from more often than they enjoyed. */
  rejected: Set<string>;
  /** Songs they enjoyed most, best first. */
  loved: string[];
}

/** The least a genre chosen at sign-up is ever liked. */
const PICKED_FLOOR = 0.55;

/** What a listener did becomes what they like. Old habits fade (half in 30 days). */
export function buildTaste(
  signals: Signal[],
  picked: string[],
  familyOf: (genre: string) => string | undefined,
  now: number,
  /** Songs they said they never want to hear. Unlike a skip, that doesn't fade. */
  disliked: string[] = [],
): Taste {
  const genres = new Map<string, number>();
  const artists = new Map<string, number>();
  const songs = new Map<string, number>();
  const heard = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);

  // The genres chosen at sign-up count like a few good listens each.
  for (const g of picked) add(genres, g, 4);

  for (const s of signals) {
    const fade = Math.pow(0.5, (now - s.at) / (30 * DAY));
    const w = s.weight * fade;
    s.tags.forEach((g, i) => add(genres, g, (w * 1) / (i + 1)));
    if (s.artistKey) add(artists, s.artistKey, w);
    if (!s.youtubeId) continue; // following an artist, not playing a song
    add(songs, s.youtubeId, w);
    heard.set(s.youtubeId, Math.max(heard.get(s.youtubeId) ?? 0, s.at));
  }

  const top = Math.max(1, ...genres.values());
  const scaled = new Map([...genres].map(([g, v]) => [g, Math.max(-1, Math.sign(v) * Math.sqrt(Math.abs(v) / top))]));
  // They stay the base for good: new habits are added on top, they don't push
  // these out. Only songs in that genre being skipped again and again does.
  for (const g of picked) {
    const v = scaled.get(g) ?? 0;
    if (v >= 0) scaled.set(g, Math.max(v, PICKED_FLOOR));
  }
  const families = new Map<string, number>();
  for (const [g, v] of scaled) {
    const f = familyOf(g);
    if (f && v > (families.get(f) ?? 0)) families.set(f, v);
  }
  const never = new Set(disliked);
  return {
    genres: scaled,
    families,
    artists: new Map([...artists].map(([a, v]) => [a, v / (Math.abs(v) + 3)])),
    heard,
    rejected: new Set([...songs].filter(([, v]) => v < -0.3).map(([id]) => id).concat(disliked)),
    loved: [...songs].filter(([id, v]) => v > 0.5 && !never.has(id)).sort((a, b) => b[1] - a[1]).map(([id]) => id),
  };
}

/** mulberry32 over a string: a repeatable number in 0..1. */
export function noise(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h += 0x6d2b79f5;
  let t = Math.imul(h ^ (h >>> 15), h | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** 0..1: on a chart, being played here, or gaining views quickly. */
export function hotness(s: Song, region: string, now: number): number {
  let chart = 0;
  for (const [r, rank] of Object.entries(s.charts)) {
    chart = Math.max(chart, (r === region ? 1 : 0.6) * (1 - (rank - 1) / 60));
  }
  let speed = 0;
  if (s.views !== null && s.publishedAt !== null) {
    const perDay = s.views / Math.max(3, (now - s.publishedAt) / DAY);
    speed = clamp01((Math.log10(perDay + 1) - 2.5) / 3.5) * 0.7;
  }
  return clamp01(Math.max(chart, s.heat * 0.9, speed));
}

/** 0..1 on a log scale: a thousand views to a billion. */
export function popularity(s: Song): number {
  return s.views === null ? 0.35 : clamp01((Math.log10(s.views + 1) - 3) / 6);
}

/** How well a song fits, about -1..1. */
export function match(s: Song, taste: Taste, neighbours: Map<string, number>, familyOf: (g: string) => string | undefined): number {
  let genre = 0;
  s.tags.forEach((g, i) => {
    const direct = taste.genres.get(g);
    const near = (taste.families.get(familyOf(g) ?? "") ?? 0) * 0.45;
    const v = (direct ?? near) / (1 + i * 0.35);
    if (Math.abs(v) > Math.abs(genre)) genre = v;
  });
  const artist = taste.artists.get(s.artistKey) ?? 0;
  const similar = neighbours.get(s.track.youtubeId) ?? 0;
  return genre * 0.55 + artist * 0.4 + similar * 0.35;
}

export interface RankContext {
  taste: Taste;
  /** Song → 0..1, from listeners with the same taste. */
  neighbours: Map<string, number>;
  /** Song → times shown lately without being played. */
  shown: Map<string, number>;
  familyOf: (genre: string) => string | undefined;
  region: string;
  now: number;
  /** Changes per visit; the same seed gives the same order. */
  seed: string;
  /** Genres that suit the hour. Only ever lifts sounds they already like. */
  mood?: Set<string>;
  /** Steers towards one song: what's playing now, for radio. */
  anchor?: Song;
}

export interface Weights {
  match: number;
  hot: number;
  popular: number;
  fresh: number;
  surprise: number;
  /** Penalty for songs they already know. 0 when favourites are welcome. */
  familiar: number;
}

export const FOR_YOU: Weights = { match: 1.6, hot: 0.35, popular: 0.3, fresh: 0.25, surprise: 0.35, familiar: 0.25 };
export const DISCOVER: Weights = { match: 1.1, hot: 0.45, popular: 0.35, fresh: 0.45, surprise: 0.5, familiar: 3 };

export function score(s: Song, c: RankContext, w: Weights): number {
  const id = s.track.youtubeId;
  const fit = match(s, c.taste, c.neighbours, c.familyOf);
  let total =
    w.match * fit +
    w.hot * hotness(s, c.region, c.now) +
    w.popular * popularity(s) +
    w.surprise * noise(c.seed + id);

  if (s.publishedAt !== null) total += w.fresh * Math.exp(-(c.now - s.publishedAt) / (75 * DAY));
  if (s.reupload) total -= 0.3;
  if (fit > 0.1 && c.mood && s.tags.some((g) => c.mood!.has(g))) total += 0.3;

  const last = c.taste.heard.get(id);
  if (last !== undefined) {
    // Just played: rest it. The rest wears off over about a week.
    total -= w.familiar + 0.9 * Math.exp(-(c.now - last) / (3 * DAY));
  }
  total -= 0.16 * Math.min(12, c.shown.get(id) ?? 0);

  if (c.anchor) {
    const shared = s.tags.filter((g) => c.anchor!.tags.includes(g)).length;
    const near = s.tags.some((g) => c.familyOf(g) !== undefined && c.anchor!.tags.some((h) => c.familyOf(h) === c.familyOf(g)));
    total += shared ? 0.7 : near ? 0.35 : 0;
    if (s.artistKey && s.artistKey === c.anchor.artistKey) total += 0.25;
  }
  return total;
}

/** Best first, rejected songs gone. */
export function rank(songs: Song[], c: RankContext, w: Weights = FOR_YOU): { song: Song; score: number }[] {
  return songs
    .filter((s) => !c.taste.rejected.has(s.track.youtubeId))
    .map((song) => ({ song, score: score(song, c, w) }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Take `n`, keeping it varied: an artist at most `perArtist` times and never
 * twice running, and each repeat of a genre costs a little more.
 */
export function pick(ranked: { song: Song; score: number }[], n: number, perArtist = 2, sameGenre = 0.06): Song[] {
  let pool = ranked.slice(0, Math.max(120, n * 5));
  const out: Song[] = [];
  const artists = new Map<string, number>();
  const genres = new Map<string, number>();
  const titles = new Set<string>();
  const taken = new Set<number>();
  while (out.length < n) {
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      if (taken.has(i)) continue;
      const { song, score: base } = pool[i];
      if (base <= bestScore) break; // sorted: nothing below can win
      const a = song.artistKey;
      if (a && (artists.get(a) ?? 0) >= perArtist) continue;
      if (titles.has(titleKey(song))) continue;
      let v = base - sameGenre * Math.min(5, genres.get(song.tags[0] ?? "") ?? 0);
      if (a && out.at(-1)?.artistKey === a) v -= 0.6;
      if (v > bestScore) {
        bestScore = v;
        best = i;
      }
    }
    if (best < 0) {
      // A shortlist full of the same few artists runs dry early: look further down.
      if (pool === ranked) break;
      pool = ranked;
      continue;
    }
    taken.add(best);
    const s = pool[best].song;
    out.push(s);
    artists.set(s.artistKey, (artists.get(s.artistKey) ?? 0) + 1);
    genres.set(s.tags[0] ?? "", (genres.get(s.tags[0] ?? "") ?? 0) + 1);
    titles.add(titleKey(s));
  }
  return out;
}

/** The same song uploaded twice (video and lyric video) counts once. */
function titleKey(s: Song): string {
  const t = s.track.title.toLowerCase().replace(/[([].*$/, "").replace(/\b(ft|feat)\b.*$/, "").replace(/[^\p{L}\p{N}]+/gu, "");
  return t.length > 3 ? `${s.artistKey}|${t}` : s.track.youtubeId;
}
