import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Equalizer } from "@/components/brand/equalizer";
import { Cover } from "@/components/cover";
import type { RoomTrack } from "@/lib/rooms/types";

/** What's playing right now, kept in view at the bottom of an overview. */
export function NowPlayingBar({ track, place, others, href }: { track: RoomTrack; place: string; others: number; href: string }) {
  return (
    <aside aria-label="Playing now" className="sticky bottom-20 z-20 sm:bottom-5">
      <Link
        href={href}
        className="group flex items-center gap-4 rounded-3xl border border-white/10 bg-neutral-900/85 p-2.5 pr-5 text-white shadow-dark backdrop-blur-2xl transition-colors hover:bg-neutral-800/90"
      >
        <Cover src={track.thumbnailUrl ?? undefined} title={track.title} sizes="56px" className="size-14 shrink-0 rounded-2xl" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{track.title}</span>
          <span className="block truncate text-sm text-white/70">{[track.artist, place].filter(Boolean).join(" · ")}</span>
        </span>
        <Equalizer bars={6} className="h-6 shrink-0" barClassName="bg-orange-400" />
        {others > 0 && <span className="hidden shrink-0 text-sm text-white/70 sm:block">{others} more playing</span>}
        <span className="hidden size-10 shrink-0 place-items-center rounded-full bg-white text-neutral-950 transition-transform group-hover:translate-x-0.5 sm:grid">
          <ArrowRight className="size-4.5" />
        </span>
      </Link>
    </aside>
  );
}
