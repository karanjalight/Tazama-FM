"use client";

import { Pause, Play } from "lucide-react";

import { Cover } from "@/components/cover";
import { usePlayer } from "@/components/player/player-provider";
import { LikeButton } from "@/components/likes/like-button";
import { SongMenu } from "@/components/likes/song-menu";
import { Equalizer } from "@/components/brand/equalizer";
import type { Track } from "@/lib/tracks";
import { cn } from "@/lib/utils";

/**
 * Apple-Music-style artwork card. Click plays the track (or toggles if it's
 * current). Pass `queue` (the row it lives in) so next/previous traverse the row.
 */
export function TrackCard({
  track,
  queue,
  fill,
  badge,
}: {
  track: Track;
  queue?: Track[];
  /** Fill the parent cell (grid layouts) instead of a fixed carousel width. */
  fill?: boolean;
  /** Optional pill rendered over the top-right of the artwork (e.g. "NEW"). */
  badge?: React.ReactNode;
}) {
  const { currentTrack, isPlaying, play, togglePlay } = usePlayer();
  const isCurrent = currentTrack?.id === track.id;
  const playingThis = isCurrent && isPlaying;

  function handleClick() {
    if (isCurrent) togglePlay();
    else play(track, queue);
  }

  return (
    <div
      className={cn(
        "group relative rounded-xl p-2 transition-colors hover:bg-card sm:p-3",
        fill ? "w-full" : "w-42 shrink-0 sm:w-48 lg:w-52",
      )}
    >
      <button
        type="button"
        onClick={handleClick}
        aria-label={`${playingThis ? "Pause" : "Play"} ${track.title}`}
        className="block w-full text-left"
      >
        <div className="relative">
          <Cover
            title={track.title}
            src={track.thumbnailUrl ?? undefined}
            sizes="(max-width: 768px) 45vw, 200px"
            className="rounded-lg shadow-lift"
          />
          <span
            className={cn(
              "absolute right-2 bottom-2 grid size-12 place-items-center rounded-full bg-play text-black shadow-xl transition duration-200 group-active:scale-95",
              playingThis
                ? "opacity-100"
                : "translate-y-2 opacity-0 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100",
            )}
          >
            {playingThis ? <Pause className="size-5 fill-current" /> : <Play className="size-5 translate-x-px fill-current" />}
          </span>
          {isCurrent && (
            <span className="absolute top-2 left-2 grid h-6 place-items-center rounded-full bg-brand px-1.5 shadow-sm">
              <Equalizer
                playing={isPlaying}
                bars={3}
                className="h-3"
                barClassName="bg-white"
              />
            </span>
          )}
          {badge && !isCurrent && (
            <span className="absolute top-2 left-2">{badge}</span>
          )}
        </div>
        <p
          className={cn(
            "mt-2.5 truncate pr-7 text-sm font-semibold",
            isCurrent ? "text-green-700 dark:text-play" : "text-foreground",
          )}
        >
          {track.title}
        </p>
        <p className="truncate pr-7 text-xs text-muted-foreground">
          {track.artist ?? "Unknown artist"}
        </p>
      </button>

      {/* Sibling overlay — never nested inside the card's play button. */}
      <LikeButton
        track={{
          videoId: track.youtubeId,
          title: track.title,
          artist: track.artist,
          thumbnailUrl: track.thumbnailUrl,
        }}
        tone="onDark"
        className="absolute top-3.5 right-3.5 opacity-0 sm:top-4.5 sm:right-4.5 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 aria-pressed:opacity-100"
      />
      <SongMenu song={track} className="absolute right-0 bottom-2 sm:right-1 sm:bottom-3" />
    </div>
  );
}

/** Placeholder shown while a genre's tracks are being seeded. */
export function TrackCardSkeleton({ fill }: { fill?: boolean }) {
  return (
    <div className={cn("p-2 sm:p-3", fill ? "w-full" : "w-42 shrink-0 sm:w-48 lg:w-52")}>
      <div className="aspect-square animate-pulse rounded-xl bg-muted" />
      <div className="mt-2.5 h-3.5 w-3/4 animate-pulse rounded bg-muted" />
      <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-muted" />
    </div>
  );
}
