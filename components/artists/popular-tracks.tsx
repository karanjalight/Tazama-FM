"use client";

import * as React from "react";

import { TrackRow } from "@/components/artists/track-row";
import type { Track } from "@/lib/tracks";

const SHORT = 6;

/** An artist's songs, biggest first. */
export function PopularTracks({ tracks }: { tracks: Track[] }) {
  const [all, setAll] = React.useState(false);
  return (
    <section aria-label="Popular songs" className="min-w-0 space-y-3">
      <h2 className="text-2xl font-bold tracking-tight text-foreground">Popular</h2>
      <div className="-mx-2">{tracks.slice(0, all ? 60 : SHORT).map((t, i) => <TrackRow key={t.id} track={t} index={i} queue={tracks} />)}</div>
      {tracks.length > SHORT && (
        <button type="button" onClick={() => setAll(!all)} className="text-sm font-bold text-muted-foreground hover:text-foreground hover:underline">
          {all ? "Show fewer" : `Show all ${Math.min(60, tracks.length)}`}
        </button>
      )}
    </section>
  );
}
