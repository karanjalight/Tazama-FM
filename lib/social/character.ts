/**
 * Someone's music character: who their listening says they are, and how they
 * look. Pure, so the same listening always gives the same character.
 */
import { genreFamily, genreLabel } from "@/lib/genres";

/** What listening adds up to. Worked out on the server, saved per person. */
export interface Mind {
  /** Genre and how much it's liked, best first. */
  genres: [string, number][];
  /** Artist key, name, and share of plays, best first. */
  artists: [string, string, number][];
  plays: number;
  /** 0..1 each, or null without enough plays to say. */
  night: number | null;
  discovery: number | null;
  loyalty: number | null;
  throwback: number | null;
  fresh: number | null;
}

export const SHAPES = ["round", "square", "puff", "drop", "cat", "horns", "star", "tape"] as const;
export const COLORS = ["ember", "mango", "lime", "mint", "sky", "indigo", "grape", "rose"] as const;
export const EYES = ["open", "sleepy", "shades", "happy", "stars", "wink"] as const;
export const MOUTHS = ["smile", "grin", "sing", "cool", "tongue"] as const;
export const HATS = ["none", "headphones", "cap", "beanie", "bucket", "cowboy", "kofia", "tam", "halo", "crown"] as const;
export const EXTRAS = ["none", "chain", "mic", "bow", "scarf", "sparks"] as const;

export interface Look {
  shape: (typeof SHAPES)[number];
  color: (typeof COLORS)[number];
  eyes: (typeof EYES)[number];
  mouth: (typeof MOUTHS)[number];
  hat: (typeof HATS)[number];
  extra: (typeof EXTRAS)[number];
}
export const LOOK_PARTS = { shape: SHAPES, color: COLORS, eyes: EYES, mouth: MOUTHS, hat: HATS, extra: EXTRAS } as const;
export type LookPart = keyof Look;

/** Items that open up with listening. Everything else is free. */
export const UNLOCKS: Partial<Record<string, number>> = {
  "shape:star": 3, "shape:tape": 4, "eyes:stars": 3, "hat:crown": 8, "hat:halo": 5, "extra:sparks": 6, "extra:chain": 2, "mouth:tongue": 2,
};
export const unlocked = (part: LookPart, value: string, level: number) => level >= (UNLOCKS[`${part}:${value}`] ?? 1);

export interface Trait { key: string; label: string; low: string; high: string; value: number }
export interface Character {
  /** "Midnight Log Drum Chaser" */
  title: string;
  /** One sentence about them. */
  line: string;
  look: Look;
  traits: Trait[];
  /** Genres they're about, as values. */
  genres: string[];
}

interface Kind { name: string; line: string; energy: number; look: Omit<Look, "eyes"> & { eyes?: Look["eyes"] } }

/** One per sound. Keyed by genre where it matters, else by genre family. */
const KINDS: Record<string, Kind> = {
  amapiano: { name: "Log Drum Chaser", line: "Waits for the log drum, then the whole room knows.", energy: 0.8, look: { shape: "puff", color: "mango", mouth: "grin", hat: "bucket", extra: "none" } },
  gengetone: { name: "Street Captain", line: "Knows every verse and the handshake that goes with it.", energy: 0.9, look: { shape: "square", color: "lime", mouth: "tongue", hat: "cap", extra: "chain" } },
  afrobeats: { name: "Party Starter", line: "Two songs in and nobody is sitting down.", energy: 0.85, look: { shape: "round", color: "ember", mouth: "grin", hat: "headphones", extra: "chain" } },
  bongo: { name: "Coastline Crooner", line: "Love songs, sea breeze, a little drama.", energy: 0.6, look: { shape: "round", color: "sky", mouth: "sing", hat: "kofia", extra: "none" } },
  "kenya-roots": { name: "Guitar Elder", line: "Keeps the old strings ringing and the dance floor full.", energy: 0.65, look: { shape: "round", color: "mango", mouth: "smile", hat: "cowboy", extra: "scarf" } },
  rhumba: { name: "Rhumba Romantic", line: "Dresses up for the guitar solo.", energy: 0.55, look: { shape: "drop", color: "rose", mouth: "smile", hat: "none", extra: "bow" } },
  gospel: { name: "Choir Leader", line: "Starts humming and somehow there is harmony.", energy: 0.55, look: { shape: "round", color: "indigo", eyes: "happy", mouth: "sing", hat: "none", extra: "bow" } },
  reggae: { name: "Lion Heart", line: "Easy pace, strong message, heavy bass.", energy: 0.45, look: { shape: "puff", color: "mint", eyes: "happy", mouth: "smile", hat: "tam", extra: "none" } },
  hiphop: { name: "Bar Collector", line: "Rewinds the line you missed and explains it.", energy: 0.75, look: { shape: "square", color: "indigo", eyes: "shades", mouth: "cool", hat: "beanie", extra: "chain" } },
  rnb: { name: "Slow Jam Dreamer", line: "Feels the bridge more than anyone should.", energy: 0.35, look: { shape: "drop", color: "grape", eyes: "sleepy", mouth: "smile", hat: "headphones", extra: "none" } },
  pop: { name: "Chorus Thief", line: "Hears it once, sings it all week.", energy: 0.7, look: { shape: "cat", color: "rose", mouth: "sing", hat: "headphones", extra: "none" } },
  rock: { name: "Amp Breaker", line: "Believes the knob goes past ten.", energy: 0.9, look: { shape: "horns", color: "ember", mouth: "tongue", hat: "none", extra: "scarf" } },
  jazz: { name: "Blue Note Wanderer", line: "Here for the notes between the notes.", energy: 0.35, look: { shape: "drop", color: "sky", eyes: "sleepy", mouth: "cool", hat: "beanie", extra: "bow" } },
  house: { name: "Strobe Runner", line: "Counts time in eight hour sets.", energy: 0.85, look: { shape: "cat", color: "lime", eyes: "shades", mouth: "smile", hat: "headphones", extra: "none" } },
  edm: { name: "Drop Hunter", line: "Lives for the second before it lands.", energy: 0.95, look: { shape: "horns", color: "sky", mouth: "grin", hat: "headphones", extra: "none" } },
  country: { name: "Porch Singer", line: "Three chords, one long road.", energy: 0.45, look: { shape: "round", color: "ember", mouth: "smile", hat: "cowboy", extra: "scarf" } },
  lofi: { name: "Cloud Drifter", line: "Soft beats, rain outside, no hurry.", energy: 0.15, look: { shape: "puff", color: "sky", eyes: "sleepy", mouth: "smile", hat: "headphones", extra: "none" } },
  latin: { name: "Fire Stepper", line: "Speaks fluent hips.", energy: 0.85, look: { shape: "horns", color: "rose", mouth: "grin", hat: "none", extra: "scarf" } },
  disco: { name: "Mirrorball Kid", line: "Was born in the wrong decade and dances anyway.", energy: 0.8, look: { shape: "round", color: "grape", eyes: "happy", mouth: "grin", hat: "headphones", extra: "bow" } },
  free: { name: "Free Spirit", line: "Follows the song, not the genre.", energy: 0.5, look: { shape: "round", color: "mint", mouth: "smile", hat: "headphones", extra: "none" } },
};
KINDS.techno = KINDS.house;
KINDS.singeli = KINDS.afrobeats;

const kindOf = (genre: string | undefined): Kind => KINDS[genre ?? ""] ?? KINDS[(genre && genreFamily(genre)) ?? ""] ?? KINDS.free;

/** The word in front: whatever they do most unlike everyone else. */
function manner(m: Mind, energy: number): string | null {
  const said: [string, number][] = [
    ["Midnight", (m.night ?? 0) - 0.5],
    ["Restless", (m.discovery ?? 0) - 0.72],
    ["Devoted", (m.loyalty ?? 0) - 0.5],
    ["Vintage", (m.throwback ?? 0) - 0.45],
    ["Front Row", (m.fresh ?? 0) - 0.4],
  ];
  const [word, by] = said.sort((a, b) => b[1] - a[1])[0];
  if (by > 0) return word;
  if (m.plays < 20) return null;
  return energy > 0.75 ? "Electric" : energy < 0.4 ? "Easygoing" : null;
}

/** Everyone's sign-up picks make a character before they have played a thing. */
export function mindFromPicks(picks: string[]): Mind {
  const genres = picks.slice(0, 8).map((g, i): [string, number] => [g, Math.max(0.4, 1 - i * 0.1)]);
  return { genres, artists: [], plays: 0, night: null, discovery: null, loyalty: null, throwback: null, fresh: null };
}

const percent = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100);

export function buildCharacter(mind: Mind, seed: string, chosen?: unknown): Character {
  const genres = mind.genres.filter(([, w]) => w > 0).slice(0, 4);
  const kind = kindOf(genres[0]?.[0]);
  const weight = genres.reduce((n, [, w]) => n + w, 0);
  const energy = weight ? genres.reduce((n, [g, w]) => n + kindOf(g).energy * w, 0) / weight : kind.energy;
  const word = manner(mind, energy);

  // People with the same taste still shouldn't all look alike.
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const second = kindOf(genres[1]?.[0]).look;
  const look: Look = {
    ...kind.look,
    shape: h % 3 === 0 ? second.shape : kind.look.shape,
    color: genres.length > 1 && (h >>> 4) % 2 ? second.color : kind.look.color,
    eyes: kind.look.eyes ?? ((mind.night ?? 0) > 0.6 ? "sleepy" : (["open", "happy", "wink", "open"] as const)[(h >>> 8) % 4]),
    hat: (h >>> 12) % 4 === 0 ? second.hat : kind.look.hat,
  };

  const traits: Trait[] = [{ key: "energy", label: "Energy", low: "Mellow", high: "Loud", value: percent(energy) }];
  const add = (key: string, label: string, low: string, high: string, v: number | null) => v !== null && traits.push({ key, label, low, high, value: percent(v) });
  add("discovery", "Curiosity", "Knows what they like", "Always exploring", mind.discovery);
  add("loyalty", "Loyalty", "Plays the field", "Ride or die", mind.loyalty);
  add("night", "Night owl", "Daylight", "After dark", mind.night);
  add("throwback", "Throwback", "This year", "Golden oldies", mind.throwback);

  return { title: [word, kind.name].filter(Boolean).join(" "), line: kind.line, look: { ...look, ...readLook(chosen) }, traits, genres: genres.map(([g]) => g) };
}

/** Only real choices survive: this comes from a column people can write to. */
export function readLook(raw: unknown): Partial<Look> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, string> = {};
  for (const part of Object.keys(LOOK_PARTS) as LookPart[]) {
    const v = (raw as Record<string, unknown>)[part];
    if (typeof v === "string" && (LOOK_PARTS[part] as readonly string[]).includes(v)) out[part] = v;
  }
  return out as Partial<Look>;
}

/** Points to levels: quick at first, then slower. */
export function levelOf(points: number): { level: number; into: number; need: number } {
  const level = Math.floor(Math.sqrt(Math.max(0, points) / 12)) + 1;
  const from = 12 * (level - 1) ** 2;
  return { level, into: points - from, need: 12 * level ** 2 - from };
}

export interface Match {
  percent: number;
  genres: string[];
  artists: string[];
}

/** How alike two people's listening is. Null when there's nothing to go on. */
export function matchMinds(a: Mind, b: Mind): Match | null {
  if (!a.genres.length || !b.genres.length) return null;
  const vector = (m: Mind) => {
    const v = new Map<string, number>();
    for (const [g, w] of m.genres) {
      if (w <= 0) continue;
      v.set(g, (v.get(g) ?? 0) + w);
      // Sounds next door count for something.
      const f = genreFamily(g);
      if (f) v.set(`~${f}`, (v.get(`~${f}`) ?? 0) + w * 0.6);
    }
    return v;
  };
  const [x, y] = [vector(a), vector(b)];
  const size = (v: Map<string, number>) => Math.sqrt([...v.values()].reduce((n, w) => n + w * w, 0));
  let dot = 0;
  for (const [g, w] of x) dot += w * (y.get(g) ?? 0);
  const sound = dot / (size(x) * size(y) || 1);

  const theirs = new Set(b.artists.map(([k]) => k));
  const both = a.artists.filter(([k]) => theirs.has(k));
  const known = Math.min(a.artists.length, b.artists.length, 8);
  const score = known >= 3 ? sound * 0.7 + Math.min(1, both.length / (known * 0.5)) * 0.3 : sound;
  const liked = new Set(b.genres.filter(([, w]) => w > 0.25).map(([g]) => g));
  return {
    percent: Math.min(99, Math.round(score * 100)),
    genres: a.genres.filter(([g, w]) => w > 0.25 && liked.has(g)).slice(0, 4).map(([g]) => genreLabel(g)),
    artists: both.slice(0, 5).map(([, name]) => name),
  };
}
