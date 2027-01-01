"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";
import { toast } from "sonner";

import { startDmAction } from "@/app/dashboard/chats/actions";
import { followAction } from "@/app/dashboard/people/actions";
import { usePlayer } from "@/components/player/player-provider";
import { toTrack } from "@/lib/social/song";
import type { Song } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { SOFT, SOLID } from "./pills";

export function FollowButton({ person, className, onChange }: { person: { id: string; name: string; followed: boolean; followsYou?: boolean }; className?: string; onChange?: (on: boolean) => void }) {
  const [on, setOn] = React.useState(person.followed);
  const [, start] = React.useTransition();
  function toggle() {
    const next = !on;
    setOn(next);
    onChange?.(next);
    start(async () => {
      if ((await followAction(person.id, next).catch(() => null))?.ok) return;
      setOn(!next);
      onChange?.(!next);
      toast.error("That didn’t go through. Please try again.");
    });
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={on} aria-label={`${on ? "Unfollow" : "Follow"} ${person.name}`} className={cn(on ? SOFT : SOLID, className)}>
      {on ? "Following" : person.followsYou ? "Follow back" : "Follow"}
    </button>
  );
}

export function MessageButton({ personId, className }: { personId: string; className?: string }) {
  const router = useRouter();
  const [busy, start] = React.useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      className={cn(SOFT, className)}
      onClick={() => start(async () => {
        const res = await startDmAction(personId);
        if (res.ok) router.push(`/dashboard/chats/${res.conversationId}`);
        else toast.error("You can’t message this person.");
      })}
    >
      Message
    </button>
  );
}

/** Play a song, or pause it if it's on. Pass the songs around it to keep going after. */
export function useSong(song: Song, queue: Song[] = [song]) {
  const { currentTrack, isPlaying, play, togglePlay } = usePlayer();
  const current = currentTrack?.youtubeId === song.youtubeId;
  return { current, playing: current && isPlaying, toggle: () => (current ? togglePlay() : play(toTrack(song), queue.map(toTrack))) };
}

export function SongButton({ song, queue, className }: { song: Song; queue?: Song[]; className?: string }) {
  const { playing, toggle } = useSong(song, queue);
  return (
    <button type="button" onClick={toggle} aria-label={`${playing ? "Pause" : "Play"} ${song.title}`} className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-play text-black shadow-lg transition hover:scale-105 active:scale-95", className)}>
      {playing ? <Pause className="size-[42%] fill-current" /> : <Play className="size-[42%] translate-x-[6%] fill-current" />}
    </button>
  );
}
