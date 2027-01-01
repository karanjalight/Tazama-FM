/** The Artists pages, decided. SERVER ONLY. */
import { genrePhoto } from "@/lib/genre-photos";
import { genreLabel } from "@/lib/genres";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Track } from "@/lib/tracks";
import { artistIndex, factsInWords, latestSong, standing, type Artist } from "./artist-index";
import type { Catalog } from "./catalog";
import type { Listener } from "./listener";
import { FOR_YOU, noise, pick, rank } from "./rank";
import type { Song } from "./types";

/** What the browser needs to draw an artist. */
export interface ArtistCardData {
  slug: string;
  name: string;
  image: string | null;
  genre: string | null;
  songs: number;
}
export interface ArtistStory extends ArtistCardData {
  story: string;
  /** Wikipedia page the story is from, or null when it's our own facts. */
  source: string | null;
  photoPage: string | null;
  tracks: Track[];
  following: boolean;
}
export interface PlaylistMeta {
  id: string;
  title: string;
  subtitle: string;
  cover: string | null;
}
export interface ArtistShelf { id: string; title: string; subtitle?: string; artists: ArtistCardData[] }

export interface ArtistsHome {
  spotlights: ArtistStory[];
  shelves: ArtistShelf[];
  stories: ArtistStory[];
  playlists: PlaylistMeta[];
  /** Genres to explore, the listener's own first. */
  genres: { value: string; label: string }[];
  /** Keys whose stories should be looked up next. */
  curious: string[];
}

const tracks = (songs: Song[]) => songs.map((s) => s.track);

export const toCard = (a: Artist): ArtistCardData => ({ slug: a.slug, name: a.name, image: a.image, genre: a.tags[0] ? genreLabel(a.tags[0]) : null, songs: a.songs.length });

/** The first sentence or two of their story, or what the catalogue shows. */
export function shortStory(a: Artist, max = 260): string {
  const full = a.facts?.story;
  if (!full) return factsInWords(a);
  let out = "";
  for (const { segment } of new Intl.Segmenter("en", { granularity: "sentence" }).segment(full)) {
    if (out && out.length + segment.length > max) break;
    out += segment;
  }
  return out.trim();
}

export function toStory(a: Artist, me: Pick<Listener, "follows">, full = false): ArtistStory {
  return {
    ...toCard(a),
    story: full ? (a.facts?.story ?? factsInWords(a)) : shortStory(a),
    source: a.facts?.story ? a.facts.storyUrl : null,
    photoPage: a.facts?.photo ? a.facts.photoPage : null,
    tracks: tracks(a.songs.slice(0, 20)),
    following: me.follows.includes(a.key),
  };
}

/** How much a listener would enjoy an artist, plus luck so each visit differs. */
function appeal(a: Artist, me: Listener, salt: string, luck = 0.5): number {
  const genre = Math.max(0, ...a.tags.map((t, i) => (me.taste.genres.get(t) ?? 0) / (1 + i * 0.4)), (me.taste.families.get(me.familyOf(a.tags[0] ?? "") ?? "") ?? 0) * 0.5);
  return genre + (me.taste.artists.get(a.key) ?? 0) * 0.6 + standing(a) * 0.4 + noise(me.seed + salt + a.key) * luck;
}

export function buildArtists(me: Listener): ArtistsHome {
  const { list, byKey } = artistIndex(me.catalog);
  const used = new Set<string>();
  const heard = (a: Artist) => a.songs.some((s) => me.taste.heard.has(s.track.youtubeId)) || me.follows.includes(a.key);
  const take = (from: Artist[], n: number, salt: string, luck?: number) => {
    const got = from.filter((a) => !used.has(a.key)).map((a) => ({ a, v: appeal(a, me, salt, luck) })).sort((x, y) => y.v - x.v).slice(0, n).map((x) => x.a);
    for (const a of got) used.add(a.key);
    return got;
  };
  const shelves: ArtistShelf[] = [];
  const shelf = (id: string, title: string, subtitle: string, artists: Artist[], least = 4) => {
    if (artists.length >= least) shelves.push({ id, title, subtitle, artists: artists.map(toCard) });
  };

  // Someone with a face and a story, a different few each visit.
  const told = list.filter((a) => a.facts?.story && a.image && a.songs.length >= 2);
  const fresh = told.filter((a) => !heard(a));
  const spotlights = take(fresh.length >= 6 ? fresh : told.length >= 6 ? told : list.filter((a) => a.songs.length >= 2), 8, "spot", 0.9);

  const mine = [
    ...me.follows.flatMap((k) => byKey.get(k) ?? []),
    ...list.filter((a) => !me.follows.includes(a.key) && (me.taste.artists.get(a.key) ?? 0) > 0.2).sort((a, b) => me.taste.artists.get(b.key)! - me.taste.artists.get(a.key)!),
  ].slice(0, 16);
  shelf("yours", "Your artists", "Follow more and they’ll be here", mine, 1);

  shelf("new", "You haven’t met yet", "Close to your taste, new to your ears", take(list.filter((a) => !heard(a)), 16, "new"));

  const stories = take(told, 8, "stories", 1.2);

  const charting = (me.catalog.charts.get(me.region) ?? []).flatMap(({ song }) => byKey.get(song.artistKey) ?? []);
  shelf("charts", "On the chart now", "Their songs are climbing this week", [...new Set(charting)].slice(0, 16));

  // The genres they chose come first, then what they've grown into.
  const grown = [...me.taste.genres].filter(([, v]) => v > 0.2).sort((a, b) => b[1] - a[1]).map(([g]) => g);
  const sounds = [...new Set([...me.picked, ...grown])];
  for (const g of sounds.slice(0, 5)) {
    shelf(`genre:${g}`, `Voices of ${genreLabel(g)}`, me.picked.includes(g) ? "Because you picked it" : "Because you play it", take(list.filter((a) => a.tags.slice(0, 2).includes(g)), 14, g));
  }

  const others = new Map<string, number>();
  for (const a of list) if (a.tags[0]) others.set(a.tags[0], (others.get(a.tags[0]) ?? 0) + 1);
  const wander = [...others].filter(([g, n]) => n >= 5 && !sounds.includes(g)).sort((a, b) => noise(me.seed + b[0]) - noise(me.seed + a[0])).map(([g]) => g);
  if (wander[0]) shelf(`wander:${wander[0]}`, `Somewhere new: ${genreLabel(wander[0])}`, "A sound you haven’t tried", take(list.filter((a) => a.tags[0] === wander[0]), 14, "wander"));

  const hosts = take(list.filter((a) => a.songs.length >= 5), 10, "playlists", 0.8);
  const playlists = hosts.map((a, i): PlaylistMeta => {
    const [essentials, mix] = artistPlaylists(a);
    return i % 2 ? mix : essentials;
  });

  return {
    spotlights: spotlights.map((a) => toStory(a, me)),
    shelves,
    stories: stories.map((a) => toStory(a, me)),
    playlists,
    genres: [...new Set([...sounds.filter((g) => others.has(g)), ...wander])].slice(0, 24).map((value) => ({ value, label: genreLabel(value) })),
    curious: [...mine, ...spotlights].map((a) => a.key),
  };
}

/** One page of the endless grid at the bottom: seeded, so pages don't repeat. */
export function exploreArtists(catalog: Catalog, opts: { genre?: string; seed: string; page: number; size?: number }): { artists: ArtistCardData[]; more: boolean } {
  const size = opts.size ?? 24;
  const all = artistIndex(catalog).list
    .filter((a) => !opts.genre || a.tags.slice(0, 2).includes(opts.genre))
    .map((a) => ({ a, v: standing(a) * (opts.genre ? 0.9 : 0.5) + noise(opts.seed + a.key) }))
    .sort((x, y) => y.v - x.v);
  const from = opts.page * size;
  return { artists: all.slice(from, from + size).map(({ a }) => toCard(a)), more: all.length > from + size };
}

/** Artists next door: shared songs first, then the same mix of genres. */
export function similarArtists(catalog: Catalog, a: Artist, seed: string, n = 14): Artist[] {
  const { list } = artistIndex(catalog);
  const together = new Set([...a.songs, ...a.features].map((s) => s.track.youtubeId));
  return list
    .filter((b) => b.key !== a.key)
    .map((b) => {
      const shared = [...b.songs, ...b.features].some((s) => together.has(s.track.youtubeId)) ? 1 : 0;
      const tags = a.tags.reduce((v, t, i) => v + (b.tags.includes(t) ? 1 / (i + 1 + b.tags.indexOf(t) * 0.5) : 0), 0);
      return { b, v: shared * 1.2 + tags, total: shared * 1.2 + tags + standing(b) * 0.35 + noise(seed + b.key) * 0.4 };
    })
    .filter((x) => x.v > 0)
    .sort((x, y) => y.total - x.total)
    .slice(0, n)
    .map((x) => x.b);
}

export function artistPlaylists(a: Artist): PlaylistMeta[] {
  const song = (i: number) => a.songs[i % a.songs.length].track.thumbnailUrl;
  const out: PlaylistMeta[] = [
    { id: `this-is-${a.slug}`, title: `This Is ${a.name}`, subtitle: "The songs to know, biggest first", cover: a.image },
    { id: `${a.slug}-radio`, title: `${a.name} Radio`, subtitle: `${a.name} and artists like them, new every day`, cover: song(1) },
  ];
  if (a.features.length + a.songs.filter((s) => /\b(ft|feat)\b|&| x /i.test(`${s.track.title} ${s.track.artist}`)).length >= 3) {
    out.push({ id: `with-${a.slug}`, title: `${a.name} & Friends`, subtitle: "Every collaboration we have", cover: song(2) });
  }
  if (a.tags[0]) out.push({ id: `genre-${a.tags[0]}`, title: `${genreLabel(a.tags[0])} Essentials`, subtitle: `Where ${a.name} comes from`, cover: genrePhoto(a.tags[0]) });
  return out;
}

const neutral = (catalog: Catalog, seed: string): Listener => ({
  catalog, seed, region: "KE", now: Date.now(), recent: [], picked: [], follows: [], familyOf: () => undefined,
  taste: { genres: new Map(), families: new Map(), artists: new Map(), heard: new Map(), rejected: new Set(), loved: [] },
  neighbours: new Map(), shown: new Map(),
});

/** An artist or genre playlist by id, or null. Radio changes daily. */
export function editorialPlaylist(catalog: Catalog, id: string): (PlaylistMeta & { tracks: Track[] }) | null {
  const { bySlug } = artistIndex(catalog);
  const today = new Date().toISOString().slice(0, 10);
  const genre = id.startsWith("genre-") ? id.slice(6) : null;
  if (genre) {
    const list = pick(rank(catalog.songs.filter((s) => s.kind === "song" && s.tags.slice(0, 2).includes(genre)), neutral(catalog, today + id)), 50, 3, 0);
    return list.length ? { id, title: `${genreLabel(genre)} Essentials`, subtitle: `The sound of ${genreLabel(genre)}`, cover: genrePhoto(genre), tracks: tracks(list) } : null;
  }
  const slug = id.replace(/^(this-is|with)-/, "").replace(/-radio$/, "");
  // A name can itself end in "-radio", so try the id's own reading first.
  const a = bySlug.get(slug);
  if (!a) return null;
  const meta = artistPlaylists(a).find((p) => p.id === id);
  if (!meta) return null;
  if (id.startsWith("this-is-")) return { ...meta, tracks: tracks([...a.songs, ...a.features]).slice(0, 50) };
  if (id.startsWith("with-")) {
    const joint = a.songs.filter((s) => /\b(ft|feat)\b|&| x /i.test(`${s.track.title} ${s.track.artist}`));
    return { ...meta, tracks: tracks([...a.features, ...joint]).slice(0, 50) };
  }
  const near = similarArtists(catalog, a, today).flatMap((b) => b.songs.slice(0, 6));
  const ctx = neutral(catalog, today + id);
  const own = pick(rank(a.songs, ctx, FOR_YOU), 12, 12, 0);
  const rest = pick(rank(near, ctx, FOR_YOU), 30, 3, 0);
  // One of theirs, then two from artists like them.
  const list = own.flatMap((s, i) => [s, ...rest.slice(i * 2, i * 2 + 2)]).concat(rest.slice(own.length * 2));
  return { ...meta, tracks: tracks(list) };
}

export function artistStats(a: Artist, region: string): { label: string; value: string }[] {
  const n = (v: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(v);
  const place = Math.min(...a.songs.map((s) => s.charts[region] ?? Infinity));
  const latest = latestSong(a);
  return [
    { label: a.songs.length === 1 ? "song on Tazama" : "songs on Tazama", value: n(a.songs.length) },
    ...(a.views > 0 ? [{ label: "YouTube views", value: n(a.views) }] : []),
    ...(Number.isFinite(place) ? [{ label: "on the chart now", value: `#${place}` }] : []),
    ...(latest ? [{ label: "latest release", value: new Date(latest.publishedAt!).toLocaleDateString("en", { month: "short", year: "numeric" }) }] : []),
  ];
}

export async function setFollow(userId: string, a: Artist, follow: boolean): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const { error } = follow
    ? await admin.from("artist_follows").upsert({ user_id: userId, artist_key: a.key, artist_name: a.name }, { onConflict: "user_id,artist_key", ignoreDuplicates: true })
    : await admin.from("artist_follows").delete().eq("user_id", userId).eq("artist_key", a.key);
  return !error;
}
