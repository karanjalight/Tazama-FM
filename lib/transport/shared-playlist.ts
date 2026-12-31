/**
 * How a vehicle's shared playlist is decided: by the passengers on board, not
 * the crew. Pure; no app imports, so `*.test.ts` can run it directly.
 *
 * Each passenger has exactly one vote, split across the genres they picked, so
 * someone who picks three genres never outweighs someone who picks one. The
 * sacco's own genres count as a single extra passenger: they decide the music
 * on an empty vehicle and fade as it fills.
 */
export const MAX_PASSENGER_GENRES = 3;
/** The most genres a mix draws from, so songs still feel like a set. */
export const MAX_MIX_GENRES = 5;
/** Votes are handed to the planner as repeats; six divides evenly by 1, 2 and 3. */
const UNITS_PER_VOTE = 6;
/** A passenger still counts this long after their phone last checked in (a locked phone stops polling). */
export const ON_BOARD_WINDOW_MS = 20 * 60 * 1000;

export interface SharedMix {
  /** Genres to play, strongest first. */
  genres: string[];
  /** The same genres repeated by weight: `buildSuggestions`' participantGenres. */
  weighted: string[];
}

export function blendSharedMix(houseGenres: readonly string[], passengers: readonly (readonly string[])[]): SharedMix {
  const units = new Map<string, number>();
  const vote = (picks: readonly string[]) => {
    const unique = [...new Set(picks.filter((g) => g && g !== "play-anything"))];
    for (const genre of unique) units.set(genre, (units.get(genre) ?? 0) + UNITS_PER_VOTE / unique.length);
  };
  for (const picks of passengers) vote(picks.slice(0, MAX_PASSENGER_GENRES));
  vote(houseGenres);

  // Map keeps insertion order and sort is stable, so ties go to passengers.
  const top = [...units.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_MIX_GENRES);
  return {
    genres: top.map(([genre]) => genre),
    weighted: top.flatMap(([genre, weight]) => Array<string>(Math.max(1, Math.round(weight))).fill(genre)),
  };
}

export interface GenreVotes {
  genre: string;
  passengers: number;
}

/** How many passengers picked each genre, most popular first. */
export function tallyGenres(passengers: readonly (readonly string[])[]): GenreVotes[] {
  const counts = new Map<string, number>();
  for (const picks of passengers) for (const g of new Set(picks)) counts.set(g, (counts.get(g) ?? 0) + 1);
  return [...counts.entries()].map(([genre, n]) => ({ genre, passengers: n })).sort((a, b) => b.passengers - a.passengers);
}

export function sameGenres(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");
}
