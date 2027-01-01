/** Searching the songs and artists we already have. Instant, free and pure. */
import { genreLabel } from "@/lib/genres";
import { artistIndex, standing, type Artist } from "./artist-index";
import type { Catalog } from "./catalog";
import { popularity } from "./rank";
import type { Song } from "./types";

export const words = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Words that say nothing about which song is meant. */
const FILLER = new Set(["by", "the", "a", "song", "songs", "music", "video", "official", "ft", "feat", "na", "ya"]);

const indexed = new WeakMap<Song, { title: string[]; artist: string[]; tags: string[] }>();
function wordsOf(s: Song) {
  let w = indexed.get(s);
  if (!w) indexed.set(s, (w = { title: words(s.track.title), artist: words(s.track.artist ?? ""), tags: s.tags.flatMap((t) => words(genreLabel(t))) }));
  return w;
}

/** True when one letter was added, dropped, swapped or mistyped. */
export function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let x = a.length - 1, y = b.length - 1;
  while (x >= i && y >= i && a[x] === b[y]) { x--; y--; }
  return x - i < 1 && y - i < 1 || (x - i === 1 && y - i === 1 && a[i] === b[y] && a[x] === b[i]);
}

/** 0..1: how well one typed word matches a list of words. */
function hit(token: string, list: string[], loose: boolean): number {
  let best = 0;
  for (const w of list) {
    if (w === token) return 1;
    if (w.startsWith(token)) best = Math.max(best, 0.8);
    else if (loose && token.length >= 4 && nearly(token, w.length > token.length + 1 ? w.slice(0, token.length) : w)) best = Math.max(best, 0.5);
  }
  return best;
}

function tokensOf(query: string): string[] {
  const all = words(query).slice(0, 8);
  const telling = all.filter((w) => !FILLER.has(w));
  return telling.length ? telling : all;
}

export function findSongs(catalog: Catalog, query: string, limit = 50): Song[] {
  const tokens = tokensOf(query);
  if (!tokens.length) return [];
  const run = (loose: boolean) => {
    const out: { s: Song; score: number }[] = [];
    for (const s of catalog.songs) {
      const w = wordsOf(s);
      let score = 0;
      for (const t of tokens) {
        const best = Math.max(hit(t, w.title, loose), hit(t, w.artist, loose) * 1.05, hit(t, w.tags, false) * 0.5);
        if (!best) { score = 0; break; }
        score += best;
      }
      if (!score) continue;
      score = score / tokens.length + popularity(s) * 0.45 + (Object.keys(s.charts).length ? 0.15 : 0) + s.heat * 0.15;
      if (w.title.join(" ") === tokens.join(" ")) score += 0.4;
      if (s.kind === "mix") score -= 0.35;
      if (s.reupload) score -= 0.25;
      out.push({ s, score });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, limit).map((o) => o.s);
  };
  const exact = run(false);
  return exact.length ? exact : run(true);
}

export function findArtists(catalog: Catalog, query: string, limit = 8): Artist[] {
  const tokens = tokensOf(query);
  if (!tokens.length) return [];
  const run = (loose: boolean) =>
    artistIndex(catalog).list.flatMap((a) => {
      const name = words(a.name);
      const hits = tokens.map((t) => hit(t, name, loose));
      // "burna last last" still means Burna Boy, but less surely.
      const matched = hits.filter(Boolean).length;
      if (!matched || (matched < tokens.length && hits[0] < 0.8)) return [];
      return [{ a, score: hits.reduce((n, h) => n + h, 0) / tokens.length + standing(a) * 0.2 + (name.join(" ") === tokens.join(" ") ? 0.5 : 0) }];
    }).sort((x, y) => y.score - x.score).slice(0, limit).map((o) => o.a);
  const exact = run(false);
  return exact.length ? exact : run(true);
}
