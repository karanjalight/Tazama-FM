"use client";

import Link from "next/link";
import { Headphones, Radio } from "lucide-react";

import { PlayPauseIcon } from "@/components/player/controls";
import { usePlayer } from "@/components/player/player-provider";
import { cn } from "@/lib/utils";
import { useLive } from "./live-provider";

/** The middle of the player bar while a room chooses the music: nothing to skip or seek, but a way back and a way out. */
export function LiveBar() {
  const { live, leave, goSolo } = useLive();
  const { isPlaying, togglePlay } = usePlayer();
  if (!live) return <div className="flex-1" />;
  const link = "text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground";
  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-5">
      <button type="button" onClick={goSolo} className={cn(link, "whitespace-nowrap max-xl:hidden")}>On my own</button>
      <button type="button" onClick={togglePlay} aria-label={isPlaying ? "Pause" : "Play"} className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-background transition-transform hover:scale-105 active:scale-95">
        <PlayPauseIcon playing={isPlaying} className="size-4" />
      </button>
      <LiveChip />
      <button type="button" onClick={leave} className={link}>Leave</button>
    </div>
  );
}

/** You're in this room. Takes you back to it. */
export function LiveChip({ onDark }: { onDark?: boolean }) {
  const { live } = useLive();
  if (!live) return null;
  return (
    <Link href={`/dashboard/live/${live.room.slug}`} aria-label={`Back to ${live.room.name}, ${live.here.length} here`} className={cn("inline-flex h-9 min-w-0 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition", onDark ? "bg-white/15 px-3" : "bg-foreground/8 hover:bg-foreground/15")}>
      {onDark ? <Radio className="size-4" /> : <><span className="size-2 shrink-0 rounded-full bg-brand" /><span className="max-w-48 truncate">{live.room.name}</span><Headphones className="size-4 shrink-0 text-muted-foreground" /></>}
      <span className="tabular-nums">{live.here.length}</span>
    </Link>
  );
}
