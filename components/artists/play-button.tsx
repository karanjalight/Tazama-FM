"use client";

import { useLikes } from "@/components/likes/likes-provider";
import { usePlayer } from "@/components/player/player-provider";
import { PlayPauseIcon } from "@/components/player/controls";
import { cn } from "@/lib/utils";
import type { Track } from "@/lib/tracks";

/**
 * The big green "play this collection" button (Spotify cue). Plays from the top
 * of `tracks`, or toggles if the player is already on a track from this set.
 */
export function PlayButton({
  tracks,
  size = "lg",
  label,
  className,
}: {
  tracks: Track[];
  size?: "sm" | "md" | "lg";
  /** Names what it plays, where the page has several of these. */
  label?: string;
  className?: string;
}) {
  const { currentTrack, isPlaying, play, togglePlay } = usePlayer();
  const { isDisliked } = useLikes();

  const inThis = currentTrack
    ? tracks.some((t) => t.id === currentTrack.id)
    : false;
  const playingThis = inThis && isPlaying;
  const disabled = tracks.length === 0;

  function handleClick() {
    if (disabled) return;
    if (inThis) togglePlay();
    else play(tracks.find((t) => !isDisliked(t.youtubeId)) ?? tracks[0], tracks);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      aria-label={[playingThis ? "Pause" : "Play", label].filter(Boolean).join(" ")}
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-play text-black shadow-lg shadow-play/30 transition hover:scale-105 hover:bg-play-strong active:scale-95 disabled:opacity-40 disabled:hover:scale-100",
        { sm: "size-10", md: "size-12", lg: "size-14" }[size],
        className,
      )}
    >
      <PlayPauseIcon playing={playingThis} className={size === "lg" ? "size-6" : "size-5"} />
    </button>
  );
}
