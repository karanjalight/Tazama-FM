import Link from "next/link";
import { Lock } from "lucide-react";

import { Cover } from "@/components/cover";
import { Equalizer } from "@/components/brand/equalizer";
import { Avatar } from "@/components/social/avatar";
import { roomGenreLabel } from "@/lib/room-genres";
import { cn } from "@/lib/utils";
import type { RoomSummary } from "@/lib/rooms/types";
import type { Face } from "@/lib/social/types";

/** A live room: what's on and who's in it. One tap and you're in. */
export function LiveRoomCard({ room, faces = [], className }: { room: RoomSummary; faces?: Face[]; className?: string }) {
  const song = room.nowPlaying;
  const n = room.listenerCount;
  return (
    <Link
      href={`/dashboard/live/${room.slug}`}
      aria-label={`${room.name}, hosted by ${room.hostName}, ${n} here`}
      className={cn("group block w-72 shrink-0 overflow-hidden rounded-2xl bg-card transition-colors hover:bg-muted active:scale-[0.98]", className)}
    >
      <span className="relative block overflow-hidden">
        <Cover title={room.name} src={song?.thumbnailUrl ?? undefined} sizes="(min-width: 768px) 400px, 90vw" className="aspect-[16/10] rounded-none transition-transform duration-500 group-hover:scale-105" />
        <span className="absolute inset-0 bg-linear-to-t from-black/80 via-black/10 to-black/20" />
        <span className={cn("absolute top-3 left-3 rounded-full px-2.5 py-1 text-xs font-bold text-white", n && room.isLive ? "bg-brand-strong" : "bg-black/60")}>{!room.isLive ? "Ended" : n ? "Live" : "Open"}</span>
        {song && (
          <span className="absolute inset-x-0 bottom-0 flex items-center gap-2.5 p-3.5 text-white">
            {n > 0 && <Equalizer bars={4} className="h-4 shrink-0" barClassName="bg-white" />}
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{song.title}</span>{song.artist && <span className="block truncate text-xs text-white/75">{song.artist}</span>}</span>
          </span>
        )}
      </span>
      <span className="block p-4">
        <span className="flex items-center gap-1.5 text-base font-bold"><span className="truncate">{room.name}</span>{room.access === "private" && <Lock aria-label="Private" className="size-3.5 shrink-0 text-muted-foreground" />}</span>
        <span className="mt-0.5 block truncate text-sm text-muted-foreground">{[`By ${room.hostName}`, ...room.genres.slice(0, 2).map(roomGenreLabel)].join(" · ")}</span>
        <span className="mt-3 flex h-8 items-center gap-2 text-sm font-medium">
          {faces.length > 0 && <span className="flex">{faces.slice(0, 4).map((p) => <Avatar key={p.id} person={p} dot={false} className="-ml-2 size-8 rounded-full ring-2 ring-card first:ml-0" />)}</span>}
          {n ? `${n} here now` : <span className="text-muted-foreground">{room.isLive ? "Walk in and start it up" : "Open it again any time"}</span>}
        </span>
      </span>
    </Link>
  );
}
