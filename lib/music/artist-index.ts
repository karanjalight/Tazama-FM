/** Every artist in the catalogue, with their songs in order. Pure. */
import { genreLabel } from "@/lib/genres";
import { slugify } from "@/lib/rooms/slug";
import type { ArtistFacts, Catalog } from "./catalog";
import { popularity } from "./rank";
import { isKnownArtist } from "./tags";
import { artistKey, leadArtist } from "./tidy";
import type { Song } from "./types";

const DAY = 86_400_000;

export interface Artist {
  key: string;
  slug: string;
  name: string;
  /** A photo of them where we have one, otherwise their biggest song's picture. */
  image: string | null;
  tags: string[];
  /** Their own songs, biggest first. */
  songs: Song[];
  /** Other artists' songs they appear on. */
  features: Song[];
  views: number;
  facts: ArtistFacts | null;
}

export interface ArtistIndex {
  /** Most established first. */
  list: Artist[];
  byKey: Map<string, Artist>;
  bySlug: Map<string, Artist>;
}

const built = new WeakMap<Catalog, ArtistIndex>();

export function artistIndex(catalog: Catalog): ArtistIndex {
  let index = built.get(catalog);
  if (!index) built.set(catalog, (index = build(catalog)));
  return index;
}

/** Everyone credited on a song besides the lead: "A & B ft. C" gives B and C. */
export function guests(song: Song): string[] {
  const text = `${song.track.artist ?? ""} & ${/\b(?:ft|feat|featuring)\b\.?\s*([^()[\]]+)/i.exec(song.track.title)?.[1] ?? ""}`;
  const keys = text.split(/\s*(?:,|&|\bx\b|\+|;|\b(?:ft|feat|featuring|and)\b\.?)\s*/i).map(artistKey);
  return [...new Set(keys)].filter((k) => k.length > 1 && k !== song.artistKey);
}

function build({ songs, facts }: Catalog): ArtistIndex {
  const byKey = new Map<string, Artist>();
  const own = songs.filter((s) => s.kind === "song" && s.artistKey && !s.reupload);
  const grouped = new Map<string, Song[]>();
  for (const s of own) {
    const list = grouped.get(s.artistKey);
    if (list) list.push(s);
    else grouped.set(s.artistKey, [s]);
  }
  for (const [key, list] of grouped) {
    const about = facts.get(key) ?? null;
    // One song from a name nobody vouches for is usually an uploader.
    if (list.length < 2 && !isKnownArtist(key) && !about?.story) continue;
    list.sort((a, b) => rate(b) - rate(a));
    const name = about?.name ?? spelling(list, key);
    if (!name || name.length > 48) continue;
    byKey.set(key, {
      key,
      slug: slugify(name) || key,
      name,
      image: about?.photo ?? list[0].track.thumbnailUrl,
      tags: commonTags(list),
      songs: list,
      features: [],
      views: list.reduce((n, s) => n + (s.views ?? 0), 0),
      facts: about,
    });
  }
  for (const s of own) for (const g of guests(s)) byKey.get(g)?.features.push(s);

  const list = [...byKey.values()].sort((a, b) => standing(b) - standing(a));
  const bySlug = new Map<string, Artist>();
  for (const a of list) {
    // Two names can make one slug: the bigger artist keeps it.
    if (bySlug.has(a.slug)) a.slug = a.key;
    bySlug.set(a.slug, a);
  }
  return { list, byKey, bySlug };
}

const rate = (s: Song) => popularity(s) + s.heat * 0.5 + (Object.keys(s.charts).length ? 0.4 : 0);

/** How established an artist is: one huge song or many good ones. */
export function standing(a: Artist): number {
  return rate(a.songs[0]) + Math.min(a.songs.length, 10) * 0.06 + (isKnownArtist(a.key) ? 0.25 : 0) + (a.facts?.story ? 0.2 : 0);
}

/** How most of their songs write the name. */
function spelling(list: Song[], key: string): string {
  const votes = new Map<string, number>();
  for (const { track } of list) {
    const whole = track.artist ?? "";
    const name = artistKey(whole) === key ? whole : leadArtist(whole);
    // ALL CAPS is how an upload is titled, not how a name is written.
    if (name) votes.set(name, (votes.get(name) ?? 0) + (name.length > 4 && name === name.toUpperCase() ? 0.4 : 1));
  }
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

function commonTags(list: Song[]): string[] {
  const n = new Map<string, number>();
  for (const s of list) s.tags.forEach((t, i) => n.set(t, (n.get(t) ?? 0) + 1 / (i + 1)));
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);
}

const compact = (n: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** A few true sentences from what the catalogue shows, for artists with no story. */
export function factsInWords(a: Artist, now = Date.now()): string {
  const [top] = a.songs;
  const out: string[] = [];
  const sound = a.tags[0] ? genreLabel(a.tags[0]) : null;
  const seen = top.views && top.views >= 10_000 ? `, watched ${compact(top.views)} times on YouTube` : "";
  out.push(sound ? `${a.name} makes ${sound}.` : `${a.name} is on Tazama.`);
  out.push(`The song to start with is “${top.track.title}”${seen}.`);
  const latest = latestSong(a);
  if (latest && latest !== top && now - latest.publishedAt! < 365 * DAY) {
    out.push(`The newest is “${latest.track.title}”, out ${new Date(latest.publishedAt!).toLocaleDateString("en", { month: "long", year: "numeric" })}.`);
  }
  return out.join(" ");
}

export function latestSong(a: Artist): Song | null {
  return a.songs.filter((s) => s.publishedAt !== null).sort((x, y) => y.publishedAt! - x.publishedAt!)[0] ?? null;
}
