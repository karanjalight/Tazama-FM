"use client";

import { TrackCard, TrackCardSkeleton } from "./track-card";
import type { Track } from "@/lib/tracks";

/** One horizontal, editorial-style row of track artwork. */
export function TrackCarousel({
  title,
  subtitle,
  tracks,
  loading,
  error,
}: {
  title: string;
  subtitle?: string;
  tracks: Track[];
  loading?: boolean;
  error?: string;
}) {
  const showSkeletons = loading && tracks.length === 0;
  const showEmpty = !loading && tracks.length === 0;

  return (
    <section className="space-y-2">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>

      {showEmpty ? (
        <p className="text-sm text-muted-foreground">
          {error
            ? `Couldn’t load tracks — ${error}`
            : "No tracks yet — they’ll appear here once the catalog is seeded."}
        </p>
      ) : (
        <div className="no-scrollbar -mx-4 flex overflow-x-auto px-2 sm:-mx-6 sm:px-3 lg:-mx-8 lg:px-5">
          {showSkeletons
            ? Array.from({ length: 6 }).map((_, i) => (
                <TrackCardSkeleton key={i} />
              ))
            : tracks.map((track) => (
                <TrackCard key={track.id} track={track} queue={tracks} />
              ))}
        </div>
      )}
    </section>
  );
}
