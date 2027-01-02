"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Users } from "lucide-react";

import { PlayPauseIcon } from "@/components/player/controls";
import { usePlayer } from "@/components/player/player-provider";
import type { LiveState } from "@/lib/live/types";
import { useLive } from "./live-provider";

/** The middle of the player bar while a room chooses the music: nothing to skip or seek, but a way out. */
export function LiveBar() {
  const { live, leave, goSolo } = useLive();
  const { isPlaying, togglePlay } = usePlayer();
  if (!live) return <div className="flex-1" />;
  const link = "text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground";
  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-5">
      <button type="button" onClick={goSolo} className={`${link} whitespace-nowrap`}>On my own</button>
      <button type="button" onClick={togglePlay} aria-label={isPlaying ? "Pause" : "Play"} className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-background transition-transform hover:scale-105 active:scale-95">
        <PlayPauseIcon playing={isPlaying} className="size-4" />
      </button>
      <button type="button" onClick={leave} className={link}>Leave</button>
    </div>
  );
}

/** The room you're in, when you're looking at anything but the room itself. */
export function useAwayFromRoom(): LiveState | null {
  const { live } = useLive();
  const pathname = usePathname();
  return live?.status === "in" && pathname !== `/dashboard/live/${live.room.slug}` ? live : null;
}

const Dot = () => (
  <span aria-hidden="true" className="relative flex size-2 shrink-0">
    <span className="absolute inset-0 animate-ping rounded-full bg-current opacity-70 motion-reduce:hidden" />
    <span className="size-2 rounded-full bg-current" />
  </span>
);

/** Phones: sits on top of the player card, above the bottom nav. */
export function LiveStrip() {
  const live = useAwayFromRoom();
  if (!live) return null;
  return (
    <Link href={`/dashboard/live/${live.room.slug}`} aria-label={`Back to ${live.room.name}, ${live.here.length} here`} className="flex h-11 items-center gap-2 bg-brand-strong pr-2.5 pl-3.5 text-sm font-semibold text-white active:bg-[#a82420]">
      <Dot />
      <span className="min-w-0 flex-1 truncate">You’re live in {live.room.name}</span>
      <span className="flex shrink-0 items-center gap-1 tabular-nums"><Users className="size-4" />{live.here.length}</span>
      <ChevronRight className="size-5 shrink-0" />
    </Link>
  );
}

/** Larger screens: in the top bar, on every page. */
export function LivePill() {
  const live = useAwayFromRoom();
  if (!live) return null;
  return (
    <Link href={`/dashboard/live/${live.room.slug}`} aria-label={`Back to ${live.room.name}, ${live.here.length} here`} className="flex h-10 min-w-0 items-center gap-2 rounded-full bg-muted pr-4 pl-1.5 text-sm font-semibold transition-colors animate-in fade-in hover:bg-foreground/15">
      <span className="flex h-7 items-center gap-1.5 rounded-full bg-brand-strong px-2.5 text-xs font-bold text-white"><Dot />Live</span>
      <span className="max-w-44 truncate max-lg:hidden">{live.room.name}</span>
      <span className="flex items-center gap-1 text-muted-foreground tabular-nums"><Users className="size-4" />{live.here.length}</span>
    </Link>
  );
}
