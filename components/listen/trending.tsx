"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Pause, Play } from "lucide-react";

import { Cover } from "@/components/cover";
import { Equalizer } from "@/components/brand/equalizer";
import { LikeButton } from "@/components/likes/like-button";
import { PlayButton } from "@/components/artists/play-button";
import { usePlayer } from "@/components/player/player-provider";
import type { Chart, ChartEntry } from "@/lib/music/home";
import type { Track } from "@/lib/tracks";
import { cn } from "@/lib/utils";

const SHORT = 10;

/** The chart: what's hot, by place, with a tab for each list we have. */
export function Trending({ charts }: { charts: Chart[] }) {
  const [id, setId] = React.useState(charts[0]?.id);
  const [all, setAll] = React.useState(false);
  const chart = charts.find((c) => c.id === id) ?? charts[0];
  if (!chart) return null;
  const queue = chart.entries.map((e) => e.track);
  const list = all ? chart.entries : chart.entries.slice(0, SHORT);

  return (
    <section aria-label="Trending now" className="space-y-4">
      <header className="flex items-center justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">Trending now</h2>
        <PlayButton tracks={queue} size="md" label="trending songs" />
      </header>

      {charts.length > 1 && (
        <div role="group" aria-label="Choose a chart" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {charts.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === chart.id}
              onClick={() => setId(c.id)}
              className={cn(
                "h-9 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors",
                c.id === chart.id ? "bg-foreground text-background" : "bg-foreground/8 text-foreground hover:bg-foreground/15",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      <ol
        className="grid grid-cols-1 gap-x-6 lg:grid-flow-col lg:grid-cols-2"
        style={{ gridTemplateRows: `repeat(${Math.ceil(list.length / 2)}, auto)` }}
      >
        {list.map((e, i) => (
          <ChartRow key={e.track.id} entry={e} place={i + 1} queue={queue} />
        ))}
      </ol>

      {chart.entries.length > SHORT && (
        <button type="button" onClick={() => setAll(!all)} className="text-sm font-bold text-muted-foreground hover:text-foreground hover:underline">
          {all ? "Show fewer" : `Show all ${chart.entries.length}`}
        </button>
      )}
    </section>
  );
}

function ChartRow({ entry, place, queue }: { entry: ChartEntry; place: number; queue: Track[] }) {
  const { track, move } = entry;
  const { currentTrack, isPlaying, play, togglePlay } = usePlayer();
  const current = currentTrack?.id === track.id;
  const playing = current && isPlaying;

  return (
    <li className="group relative flex min-w-0 items-center rounded-lg pr-2 transition-colors hover:bg-foreground/8">
      <button
        type="button"
        onClick={() => (current ? togglePlay() : play(track, queue))}
        aria-label={`${playing ? "Pause" : "Play"} ${track.title}${track.artist ? ` by ${track.artist}` : ""}, number ${place}`}
        className="flex min-w-0 flex-1 items-center gap-3 p-2 text-left sm:gap-4"
      >
        <span className={cn("w-7 shrink-0 text-center text-xl font-extrabold tabular-nums", place <= 3 ? "text-brand" : "text-foreground")}>{place}</span>
        <span className="relative size-13 shrink-0">
          <Cover title={track.title} src={track.thumbnailUrl ?? undefined} sizes="52px" className="rounded-md" />
          <span className={cn("absolute inset-0 grid place-items-center rounded-md bg-black/55 text-white transition-opacity", current ? "opacity-100" : "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100")}>
            {playing ? (
              <>
                <Equalizer playing bars={3} className="h-4 group-hover:hidden" barClassName="bg-white" />
                <Pause className="hidden size-5 fill-current group-hover:block" />
              </>
            ) : (
              <Play className="size-5 translate-x-px fill-current" />
            )}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate font-semibold", current ? "text-green-700 dark:text-play" : "text-foreground")}>{track.title}</span>
          <span className="block truncate text-sm text-muted-foreground">{track.artist ?? "Unknown artist"}</span>
        </span>
        <Move move={move} />
      </button>
      <LikeButton track={{ videoId: track.youtubeId, title: track.title, artist: track.artist, thumbnailUrl: track.thumbnailUrl }} />
    </li>
  );
}

function Move({ move }: { move: ChartEntry["move"] }) {
  if (move === null || move === 0) return null;
  if (move === "new") return <span className="shrink-0 rounded-full bg-brand/15 px-2 py-0.5 text-xs font-bold text-brand">New</span>;
  const up = move > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={cn("flex shrink-0 items-center gap-0.5 text-sm font-semibold tabular-nums", up ? "text-green-700 dark:text-play" : "text-muted-foreground")}>
      <Icon className="size-4" aria-label={up ? "Up" : "Down"} />
      {Math.abs(move)}
    </span>
  );
}
