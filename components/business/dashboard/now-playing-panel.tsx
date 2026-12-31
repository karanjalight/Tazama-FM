import Link from "next/link";
import { Music2 } from "lucide-react";

import { Equalizer } from "@/components/brand/equalizer";
import { Cover } from "@/components/cover";
import type { RoomTrack } from "@/lib/rooms/types";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

export interface DashboardNowPlayingEntry {
  branchId: string;
  branchName: string;
  track: RoomTrack | null;
  isPlaying: boolean;
}

export function NowPlayingPanel({ entries }: { entries: DashboardNowPlayingEntry[] }) {
  const playing = entries.filter(
    (e): e is DashboardNowPlayingEntry & { track: RoomTrack } => e.isPlaying && e.track !== null,
  );
  const [hero, ...rest] = playing;

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-foreground">Now playing</h2>
        <Link
          href="/business/branches"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          View all
        </Link>
      </div>

      {hero ? (
        <>
          <div className="mt-4 flex gap-3">
            <Cover src={hero.track.thumbnailUrl ?? undefined} title={hero.track.title} sizes="80px" className="size-20 shrink-0 rounded-2xl" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-foreground">{hero.track.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {hero.track.artist ?? "Unknown artist"} · {hero.branchName}
              </p>
              <Equalizer bars={6} className="mt-2.5 h-5" barClassName="bg-violet-500" />
            </div>
          </div>

          {rest.length > 0 && (
            <div className="mt-5">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Also playing</p>
              <ul className="space-y-2.5">
                {rest.map((entry) => (
                  <li key={entry.branchId} className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Cover src={entry.track.thumbnailUrl ?? undefined} title={entry.track.title} sizes="44px" className="size-11 shrink-0 rounded-lg" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {entry.track.title}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {entry.track.artist ?? "Unknown artist"}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {entry.branchName}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <div className="mt-6 flex flex-col items-center gap-2 py-6 text-center">
          <Music2 className="size-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Nothing playing across your locations right now.
          </p>
        </div>
      )}
    </div>
  );
}
