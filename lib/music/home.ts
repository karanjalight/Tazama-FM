/** The listener's home page, decided. SERVER ONLY. */
import { createAdminClient } from "@/lib/supabase/admin";
import { genreLabel } from "@/lib/genres";
import type { Track } from "@/lib/tracks";
import type { Catalog } from "./catalog";
import type { Listener } from "./listener";
import { DISCOVER, FOR_YOU, hotness, noise, pick, popularity, rank, type Weights } from "./rank";
import { artistIndex } from "./artist-index";
import { toCard, type ArtistCardData } from "./artists";
import { CHART_REGIONS, type RefreshFor } from "./refresh";
import { isKnownArtist } from "./tags";
import type { Song } from "./types";

const DAY = 86_400_000;

export interface ChartEntry {
  track: Track;
  /** Places moved since last time; "new" for a first appearance, null unknown. */
  move: number | "new" | null;
}
export interface Chart { id: string; label: string; entries: ChartEntry[] }
export interface Mix { id: string; title: string; subtitle: string; tracks: Track[] }
export interface ArtistPick extends ArtistCardData { tracks: Track[] }
export interface Row { id: string; title: string; subtitle?: string; tracks: Track[] }

export interface Home {
  /** The banner's mix. */
  lead: Track[];
  charts: Chart[];
  discover: Track[];
  mixes: Mix[];
  releases: Track[];
  because: Row[];
  artists: ArtistPick[];
  throwbacks: Track[];
  sets: Track[];
  /** Songs to rest on the next visit. */
  shown: string[];
  refresh: RefreshFor;
}

const COUNTRY: Record<string, string> = { KE: "Kenya", TZ: "Tanzania", UG: "Uganda", NG: "Nigeria", ZA: "South Africa", US: "United States", GB: "United Kingdom" };

const names = (songs: Song[], n = 3) => {
  const list = [...new Set(songs.map((s) => s.track.artist).filter((a): a is string => !!a))].slice(0, n);
  return list.length ? `${list.join(", ")} and more` : "";
};

const tracks = (songs: Song[]) => songs.map((s) => s.track);

/** What's hot, whatever anyone's taste: one list per chart we have. */
export function buildCharts(catalog: Catalog, region: string, now = Date.now()): Chart[] {
  const out: Chart[] = [];
  const local = catalog.charts.get(region);
  const chart = (id: string, label: string, list: NonNullable<typeof local>): Chart => {
    // On a chart's first day everything would be "new", which says nothing.
    const compared = list.some((e) => e.prev !== null);
    return {
      id, label,
      entries: list.slice(0, 20).map(({ song, rank: place, prev }) => ({ track: song.track, move: !compared ? null : prev === null ? "new" : prev - place })),
    };
  };
  if (local && local.length >= 5) out.push(chart(region, COUNTRY[region], local));

  const heat = catalog.songs
    .filter((s) => s.kind === "song")
    .map((song) => ({ song, score: hotness(song, region, now) + song.heat * 0.4 + popularity(song) * 0.15 + (isKnownArtist(song.artistKey) ? 0.1 : 0) }))
    .sort((a, b) => b.score - a.score);
  const hot = pick(heat, 20, 2, 0.02);
  if (hot.length) out.push({ id: "tazama", label: out.length ? "On Tazama" : "Right now", entries: hot.map((s) => ({ track: s.track, move: null })) });

  for (const r of ["KE", "NG", "TZ", "ZA", "US"]) {
    const list = catalog.charts.get(r);
    if (r !== region && list && list.length >= 10) out.push(chart(r, COUNTRY[r], list));
  }
  return out;
}

export function buildHome(me: Listener): Home {
  const all = me.catalog.songs;
  const songs = all.filter((s) => s.kind === "song");
  const used = new Set<string>();
  /** Pick for one row, leaving out what an earlier row already took. */
  const take = (from: Song[], n: number, weights: Weights, salt: string, perArtist = 2) => {
    const ranked = rank(from.filter((s) => !used.has(s.track.youtubeId)), { ...me, seed: me.seed + salt }, weights);
    const got = pick(ranked, n, perArtist);
    for (const s of got) used.add(s.track.youtubeId);
    return got;
  };
  const likes = (s: Song) => s.tags.some((g) => (me.taste.genres.get(g) ?? 0) > 0.15) || (me.taste.artists.get(s.artistKey) ?? 0) > 0.2;

  /**
   * What they chose at sign-up is the base of every list: at least two songs in
   * five come from those genres, shared out evenly, however their habits drift.
   */
  const based = (from: Song[], n: number, weights: Weights, salt: string, perArtist: number) => {
    const picks = me.picked.slice(0, 8);
    const each = picks.length ? Math.ceil((n * 0.4) / picks.length) : 0;
    const base = picks.map((g) => take(from.filter((s) => s.tags.slice(0, 2).includes(g)), each, weights, salt + g, perArtist));
    const turns = Array.from({ length: each }, (_, i) => base.flatMap((list) => list[i] ?? [])).flat().slice(0, Math.ceil(n * 0.4));
    const rest = take(from, n - turns.length, weights, salt, perArtist);
    return Array.from({ length: Math.max(turns.length, rest.length) }, (_, i) => [turns[i], ...rest.slice(Math.floor(i * 1.5), Math.floor((i + 1) * 1.5))]).flat().filter((s): s is Song => !!s).slice(0, n);
  };

  const lead = based(songs, 30, FOR_YOU, "lead", 2);
  const discover = based(songs.filter((s) => !me.taste.heard.has(s.track.youtubeId)), 20, DISCOVER, "discover", 1);

  const recent = songs.filter((s) => s.publishedAt !== null && me.now - s.publishedAt < 90 * DAY);
  const tasteful = recent.filter(likes);
  const releases = take(tasteful.length >= 8 ? tasteful : recent, 16, { ...DISCOVER, fresh: 1 }, "new", 1);

  // "Because you like …": their best-loved songs, a different pair each visit.
  const because: Row[] = [];
  const loved = [...new Set([...me.recent.slice(0, 12).filter((id) => me.taste.loved.includes(id)), ...me.taste.loved.slice(0, 15)])]
    .map((id) => me.catalog.byId.get(id))
    .filter((s): s is Song => !!s && s.kind === "song" && s.tags.length > 0);
  for (const anchor of pick(rank(loved, me, { match: 0, hot: 0, popular: 0, fresh: 0, surprise: 2, familiar: 0 }), 2, 1)) {
    const near = songs.filter((s) => s !== anchor && (s.artistKey === anchor.artistKey || s.tags.some((g) => anchor.tags.includes(g))));
    const list = take(near, 14, FOR_YOU, anchor.track.youtubeId);
    if (list.length >= 6) because.push({ id: anchor.track.youtubeId, title: `Because you like ${anchor.track.title}`, subtitle: anchor.track.artist ?? undefined, tracks: tracks(list) });
  }

  // Mixes may share songs with the rows above: they're whole playlists.
  const mixes: Mix[] = [];
  const genres = [...me.taste.genres].filter(([, v]) => v > 0.2).sort((a, b) => b[1] - a[1]);
  const sounds = [...new Set([...me.picked.slice(0, 6), ...genres.map(([g]) => g)])].slice(0, 10);
  for (const g of sounds) {
    const from = songs.filter((s) => s.tags.slice(0, 2).includes(g));
    if (from.length < 8) continue;
    const list = pick(rank(from, { ...me, seed: me.seed + g }), 30, 3, 0);
    mixes.push({ id: g, title: `${genreLabel(g)} Mix`, subtitle: me.picked.includes(g) ? `You picked it: ${names(list, 2)}` : names(list), tracks: tracks(list) });
  }

  const artists = artistIndex(me.catalog).list
    .map((a) => {
      const fit = Math.max(0, ...a.tags.map((t, i) => (me.taste.genres.get(t) ?? 0) / (1 + i * 0.4)));
      return { a, score: (me.taste.artists.get(a.key) ?? 0) * 2 + fit + popularity(a.songs[0]) * 0.6 + Math.min(a.songs.length, 6) * 0.08 + noise(me.seed + a.key) * 0.5 };
    })
    .filter(({ a, score }) => a.songs.length >= 2 && score > 0.5)
    .sort((x, y) => y.score - x.score)
    .slice(0, 14)
    .map(({ a }) => ({ ...toCard(a), tracks: tracks(a.songs.slice(0, 20)) }));

  const old = songs.filter((s) => s.publishedAt !== null && me.now - s.publishedAt > 8 * 365 * DAY && likes(s));
  const throwbacks = take(old, 16, { ...FOR_YOU, hot: 0, popular: 0.8, fresh: 0, familiar: 0 }, "old");
  const sets = take(all.filter((s) => s.kind === "mix" && likes(s)), 12, FOR_YOU, "sets");

  const channels = all
    .filter((s) => s.channelId && (me.taste.artists.get(s.artistKey) ?? 0) > 0.15 && s.ownUpload)
    .sort((a, b) => (me.taste.artists.get(b.artistKey) ?? 0) - (me.taste.artists.get(a.artistKey) ?? 0));

  return {
    lead: tracks(lead),
    charts: buildCharts(me.catalog, me.region, me.now),
    discover: tracks(discover),
    mixes,
    releases: releases.length >= 5 ? tracks(releases) : [],
    because,
    artists,
    throwbacks: throwbacks.length >= 5 ? tracks(throwbacks) : [],
    sets: sets.length >= 4 ? tracks(sets) : [],
    // Roughly what's visible before anyone swipes.
    shown: [lead.slice(0, 5), discover.slice(0, 8), releases.slice(0, 6)].flat().map((s) => s.track.youtubeId),
    refresh: { genres: sounds, channelIds: [...new Set(channels.map((s) => s.channelId!))] },
  };
}

/** Where the listener is, for charts. Falls back to Kenya. */
export function chartRegion(country: string | null): string {
  return country && CHART_REGIONS.includes(country) ? country : "KE";
}

/** Remember what was on the page, so the next visit brings other songs. */
export async function recordShown(userId: string, ids: string[]): Promise<void> {
  if (ids.length) await createAdminClient()?.rpc("record_impressions", { p_user: userId, p_ids: ids });
}

/** What plays next, forever: close to the current song, true to the listener. */
export function radio(me: Listener, currentId: string | null, queued: string[], n = 15): Track[] {
  const skip = new Set(queued);
  const anchor = currentId ? me.catalog.byId.get(currentId) : undefined;
  // Someone playing DJ sets gets another; everyone else gets songs.
  const kind = anchor?.kind === "mix" ? "mix" : "song";
  const from = me.catalog.songs.filter((s) => s.kind === kind && !skip.has(s.track.youtubeId));
  const ranked = rank(from, { ...me, anchor: anchor?.tags.length ? anchor : undefined }, { ...FOR_YOU, familiar: 0.1 });
  return tracks(pick(ranked, n, 2, 0.03));
}
