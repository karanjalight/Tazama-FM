import type { Track } from "@/lib/tracks";
import type { Kind } from "./tidy";

/** A catalogue track with everything the ranker needs to know about it. */
export interface Song {
  track: Track;
  kind: Kind;
  tags: string[];
  artistKey: string;
  /** Posted by a lyrics page or promo channel, with no artist we can name. */
  reupload: boolean;
  channelId: string | null;
  /** The channel that posted it is the artist's own. */
  ownUpload: boolean;
  publishedAt: number | null;
  views: number | null;
  /** Best chart position per region. */
  charts: Record<string, number>;
  /** 0..1, how much Tazama as a whole is playing it lately. */
  heat: number;
}

/** One thing a listener did with a song. */
export interface Signal {
  youtubeId: string;
  artistKey: string;
  tags: string[];
  /** Negative for a skip. */
  weight: number;
  at: number;
}
