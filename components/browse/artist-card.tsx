"use client";

import { Pause, Play } from "lucide-react";

import { Cover } from "@/components/cover";
import { usePlayer } from "@/components/player/player-provider";
import { genreLabel } from "@/lib/genres";
import { cn } from "@/lib/utils";
import type { DiscoveryArtist } from "@/lib/discovery";

/** A circular artist card. Tap to start their track (the radio rolls on from there). */
export function ArtistCard({ artist }: { artist: DiscoveryArtist }) {
  const { currentTrack, isPlaying, play, togglePlay } = usePlayer();
  const t = artist.track;
  const isCurrent = currentTrack?.id === t.id;
  const playingThis = isCurrent && isPlaying;
  const subtitle =
    artist.trackCount > 1 ? `${artist.trackCount} tracks` : genreLabel(artist.genre);

  return (
    <button
      type="button"
      onClick={() => (isCurrent ? togglePlay() : play(t, [t]))}
      aria-label={`Play ${artist.name}`}
      className="group w-32 shrink-0 text-center sm:w-36"
    >
      <div className="relative">
        <Cover
          title={artist.name}
          src={t.thumbnailUrl ?? undefined}
          sizes="144px"
          className="rounded-full shadow-soft transition-shadow group-hover:shadow-lift"
        />
        <span
          className={cn(
            "absolute right-2 bottom-2 grid size-12 place-items-center rounded-full bg-play text-black shadow-xl transition duration-200 group-active:scale-95",
            playingThis ? "opacity-100" : "translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100",
          )}
        >
          {playingThis ? <Pause className="size-5 fill-current" /> : <Play className="size-5 translate-x-px fill-current" />}
        </span>
      </div>
      <p
        className={cn(
          "mt-3 truncate text-sm font-semibold",
          isCurrent ? "text-green-700 dark:text-play" : "text-foreground",
        )}
      >
        {artist.name}
      </p>
      <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
    </button>
  );
}
