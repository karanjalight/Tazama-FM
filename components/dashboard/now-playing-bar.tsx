"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  ChevronUp,
  ListMusic,
  MonitorPlay,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from "lucide-react";

import { Cover } from "@/components/cover";
import { Equalizer } from "@/components/brand/equalizer";
import { PlayPauseIcon, Scrubber, VolumeSlider } from "@/components/player/controls";
import { formatTime } from "@/components/player/format";
import { usePlayer } from "@/components/player/player-provider";
import { LiveBar, LiveChip } from "@/components/live-room/live-bar";
import { useLive } from "@/components/live-room/live-provider";
import { LikeButton } from "@/components/likes/like-button";
import { cn } from "@/lib/utils";

/**
 * Persistent now-playing bar. Full transport (shuffle / prev / play / next /
 * repeat), a seekable scrubber, volume, and entry points into the fullscreen
 * artwork & video views — all wired to the single global player.
 */
export function NowPlayingBar() {
  const {
    currentTrack: current,
    isPlaying,
    positionMs,
    durationMs,
    volume,
    isMuted,
    repeat,
    shuffle,
    togglePlay,
    next,
    previous,
    seekTo,
    setVolume,
    toggleMute,
    toggleRepeat,
    toggleShuffle,
    expand,
    isQueueOpen,
    toggleQueue,
    isRoom,
  } = usePlayer();

  const { live } = useLive();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const hasTrack = current !== null;
  const RepeatGlyph = repeat === "one" ? Repeat1 : Repeat;

  const room = live?.status === "in" ? live.room : null;
  const onRoomPage = room !== null && pathname === `/dashboard/live/${room.slug}`;
  const artist = isRoom && room ? `Live in ${room.name}` : (current?.artist ?? "Unknown artist");

  return (
    <>
    {/* On phones a room's own page has the song and its controls at the top. */}
    {current && !onRoomPage && (
      <div className="fixed inset-x-2 bottom-17 z-40 overflow-hidden rounded-lg bg-neutral-800 text-white shadow-lift md:hidden">
        <div className="flex h-14 items-center gap-1 pr-1.5 pl-2">
          <button type="button" onClick={() => (isRoom && room ? router.push(`/dashboard/live/${room.slug}`) : expand())} aria-label={isRoom && room ? `Back to ${room.name}` : "Open full screen player"} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <Cover title={current.title} src={current.thumbnailUrl ?? undefined} sizes="40px" className="size-10 shrink-0 rounded-md" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{current.title}</span>
              <span className="flex items-center gap-1.5 text-xs text-white/70">{isRoom && <span className="size-1.5 shrink-0 rounded-full bg-brand" />}<span className="truncate">{artist}</span></span>
            </span>
          </button>
          {room && !isRoom ? <LiveChip onDark /> : <LikeButton
            tone="onDark"
            track={{ videoId: current.youtubeId, title: current.title, artist: current.artist, thumbnailUrl: current.thumbnailUrl }}
          />}
          <button type="button" onClick={togglePlay} aria-label={isPlaying ? "Pause" : "Play"} className="grid size-11 place-items-center">
            <PlayPauseIcon playing={isPlaying} className="size-6" />
          </button>
        </div>
        <div aria-hidden="true" className="h-0.5 bg-white/20">
          <div className="h-full bg-white" style={{ width: `${durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0}%` }} />
        </div>
      </div>
    )}

    <div className="fixed inset-x-0 bottom-0 z-40 hidden bg-(--canvas) md:block">
      <div className="flex h-20 items-center gap-4 px-4">
        {/* ── now playing (click to expand to artwork view) ── */}
        <div className="flex min-w-0 items-center gap-3 md:w-56 lg:w-80">
          {hasTrack ? (
            <button
              type="button"
              onClick={() => expand()}
              aria-label="Open full screen player"
              className="group flex min-w-0 items-center gap-3 text-left"
            >
              <div className="relative shrink-0">
                <Cover
                  title={current.title}
                  src={current.thumbnailUrl ?? undefined}
                  sizes="48px"
                  className="size-14 rounded-md transition-transform group-hover:scale-[1.03]"
                />
                <span className="absolute inset-0 grid place-items-center rounded-lg bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                  <ChevronUp className="size-5 text-white" />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
                  {current.title}
                  {isPlaying && (
                    <Equalizer bars={3} className="h-3 shrink-0" barClassName="bg-brand" />
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {artist}
                </p>
              </div>
            </button>
          ) : (
            <>
              <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <Play className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-muted-foreground">
                  Nothing playing
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  Pick a track to start
                </p>
              </div>
            </>
          )}
          {current && (
            <LikeButton
              track={{
                videoId: current.youtubeId,
                title: current.title,
                artist: current.artist,
                thumbnailUrl: current.thumbnailUrl,
              }}
            />
          )}
        </div>

        {/* ── transport + progress ── */}
        {isRoom ? <LiveBar /> : <div className="flex flex-1 flex-col items-center gap-1.5">
          <div className="flex items-center gap-4 text-muted-foreground sm:gap-5">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Shuffle"
              aria-pressed={shuffle}
              className={cn(
                "transition-colors",
                shuffle ? "text-green-700 dark:text-play" : "hover:text-foreground",
              )}
            >
              <Shuffle className="size-4" />
            </button>
            <button
              type="button"
              onClick={previous}
              disabled={!hasTrack}
              aria-label="Previous"
              className="transition-colors hover:text-foreground disabled:opacity-40 disabled:hover:text-muted-foreground"
            >
              <SkipBack className="size-5 fill-current" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              disabled={!hasTrack}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="grid size-10 place-items-center rounded-full bg-foreground text-background transition-transform hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
            >
              <PlayPauseIcon playing={isPlaying} className="size-4" />
            </button>
            <button
              type="button"
              onClick={next}
              disabled={!hasTrack}
              aria-label="Next"
              className="transition-colors hover:text-foreground disabled:opacity-40 disabled:hover:text-muted-foreground"
            >
              <SkipForward className="size-5 fill-current" />
            </button>
            <button
              type="button"
              onClick={toggleRepeat}
              aria-label={`Repeat: ${repeat}`}
              aria-pressed={repeat !== "off"}
              className={cn(
                "transition-colors",
                repeat !== "off" ? "text-green-700 dark:text-play" : "hover:text-foreground",
              )}
            >
              <RepeatGlyph className="size-4" />
            </button>
          </div>

          <div className="flex w-full max-w-xl items-center gap-2">
            <span className="w-9 shrink-0 text-right font-mono text-[11px] text-muted-foreground">
              {formatTime(positionMs)}
            </span>
            <Scrubber
              positionMs={positionMs}
              durationMs={durationMs}
              onSeek={seekTo}
              className="flex-1"
            />
            <span className="w-9 shrink-0 font-mono text-[11px] text-muted-foreground">
              {formatTime(durationMs)}
            </span>
          </div>
        </div>}

        {room && !isRoom && !onRoomPage && <LiveChip />}

        {/* ── volume + view controls ── */}
        <div className="hidden items-center justify-end gap-1 lg:flex lg:w-80">
          <VolumeSlider
            volume={volume}
            isMuted={isMuted}
            onVolume={setVolume}
            onToggleMute={toggleMute}
            sliderClassName="w-24"
            className="mr-1"
          />
          <button
            type="button"
            onClick={toggleQueue}
            disabled={!hasTrack || isRoom}
            aria-label="Toggle Now Playing panel"
            aria-pressed={isQueueOpen && hasTrack}
            className={cn(
              "grid size-9 place-items-center rounded-full transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent",
              isQueueOpen && hasTrack ? "text-green-700 dark:text-play" : "text-muted-foreground",
            )}
          >
            <ListMusic className="size-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => expand({ video: true })}
            disabled={!hasTrack}
            aria-label="Watch video"
            className="grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <MonitorPlay className="size-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => expand()}
            disabled={!hasTrack}
            aria-label="Open full screen player"
            className="grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <ChevronUp className="size-5" />
          </button>
        </div>
      </div>
    </div>
    </>
  );
}
