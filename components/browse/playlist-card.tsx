"use client";

import { Pause, Play } from "lucide-react";

import { Cover } from "@/components/cover";
import { usePlayer } from "@/components/player/player-provider";
import { cn } from "@/lib/utils";
import type { DiscoveryPlaylist } from "@/lib/discovery";

/** A mix/playlist card. Tap to play the whole mix as the player queue. */
export function PlaylistCard({ playlist }: { playlist: DiscoveryPlaylist }) {
  const { currentTrack, isPlaying, play, togglePlay } = usePlayer();
  const active =
    !!currentTrack && playlist.tracks.some((t) => t.id === currentTrack.id);
  const playingThis = active && isPlaying;

  function onClick() {
    const first = playlist.tracks[0];
    if (active) togglePlay();
    else if (first) play(first, playlist.tracks);
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Play ${playlist.title}`}
      className="group w-44 shrink-0 text-left sm:w-48"
    >
      <div className="relative">
        <Cover
          title={playlist.title}
          src={playlist.cover ?? undefined}
          sizes="(max-width: 768px) 45vw, 200px"
          className="rounded-xl shadow-soft transition-shadow group-hover:shadow-lift"
        />
        <span
          className={cn(
            "absolute right-2 bottom-2 grid size-12 place-items-center rounded-full bg-play text-black shadow-xl transition duration-200 group-active:scale-95",
            playingThis ? "opacity-100" : "translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100",
          )}
        >
          {playingThis ? <Pause className="size-5 fill-current" /> : <Play className="size-5 translate-x-px fill-current" />}
        </span>
        <span className="absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
          {playlist.tracks.length} tracks
        </span>
      </div>
      <p
        className={cn(
          "mt-2.5 truncate text-sm font-semibold",
          active ? "text-green-700 dark:text-play" : "text-foreground",
        )}
      >
        {playlist.title}
      </p>
      <p className="truncate text-xs text-muted-foreground">
        {playlist.subtitle}
      </p>
    </button>
  );
}
