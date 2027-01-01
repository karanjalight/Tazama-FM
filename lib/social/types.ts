import type { Character, Match } from "./character";

export interface Song {
  youtubeId: string;
  title: string;
  artist: string | null;
  thumbnailUrl: string;
}

/** A person as others see them. */
export interface Person {
  id: string;
  name: string;
  handle: string;
  bio: string;
  character: Character;
  level: number;
  points: number;
  followers: number;
  following: number;
  posts: number;
  followed: boolean;
  followsYou: boolean;
  youBlocked: boolean;
  /** False when they keep their listening private. */
  open: boolean;
  /** Most recent song, within a day. Live when it started minutes ago. */
  last: (Song & { at: string; live: boolean }) | null;
  anthem: Song | null;
  /** Taste in common with the viewer; null for yourself or with nothing to compare. */
  match: Match | null;
  you: boolean;
}

/** Just enough to draw someone beside what they did. */
export type Face = Pick<Person, "id" | "name" | "handle" | "character" | "level" | "last">;

export interface Post {
  id: string;
  /** Null for the daily battle, which Tazama sets. */
  by: Face | null;
  kind: "track" | "battle" | "character";
  caption: string;
  tracks: Song[];
  card: { title: string; line: string; character: Character; level: number } | null;
  daily: boolean;
  at: string;
  likes: number;
  liked: boolean;
  likedBy: string | null;
  comments: number;
  votes: [number, number];
  vote: 0 | 1 | null;
  mine: boolean;
}

export interface Comment { id: string; by: Face; body: string; track: Song | null; at: string; mine: boolean }

export interface Story { person: Face; followed: boolean; you: boolean; at: string; live: boolean; songs: (Song & { at: string; times: number })[] }

export interface Activity {
  id: string;
  by: Face & { followed: boolean };
  kind: "follow" | "like" | "comment" | "vote";
  at: string;
  fresh: boolean;
  post: { id: string; image: string | null } | null;
  text: string | null;
}

export interface FeedPage { posts: Post[]; next: string | null }
