"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { FollowButton } from "@/components/artists/follow-button";
import { PlayButton } from "@/components/artists/play-button";
import { Cover } from "@/components/cover";
import type { ArtistStory } from "@/lib/music/artists";
import { posterColors } from "@/lib/poster-colors";
import { cn } from "@/lib/utils";

/** Meet an artist: face, story and music. The next one is a tap away. */
export function Spotlight({ artists }: { artists: ArtistStory[] }) {
  const [i, setI] = React.useState(0);
  const a = artists[i];
  if (!a) return null;
  const go = (step: number) => setI((i + step + artists.length) % artists.length);
  const [from, to] = posterColors(a.slug);
  const arrow = "grid size-10 place-items-center rounded-full bg-black/25 transition-colors hover:bg-black/45";

  return (
    <section aria-label="Meet an artist" className="relative isolate overflow-hidden rounded-2xl text-white transition-colors" style={{ background: `linear-gradient(115deg, ${from} 25%, ${to})` }}>
      <div key={a.slug} className="flex animate-in flex-col duration-500 fade-in sm:flex-row sm:items-stretch">
        <div className="relative aspect-4/3 w-full shrink-0 sm:aspect-auto sm:w-72 lg:w-96">
          <Cover title={a.name} src={a.image ?? undefined} sizes="384px" priority className="absolute inset-0 aspect-auto size-full rounded-none" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col p-5 sm:min-h-84 sm:p-8">
          <p className="text-sm font-semibold text-white/85">{a.genre ? `Meet a voice of ${a.genre}` : "Meet an artist"}</p>
          <h2 className="mt-1 text-3xl leading-[1.02] font-extrabold tracking-tight text-balance break-words sm:text-5xl">
            <Link href={`/dashboard/artists/${a.slug}`} className="hover:underline">{a.name}</Link>
          </h2>
          <p className="mt-4 line-clamp-6 max-w-prose text-[15px] leading-relaxed text-white/90 sm:line-clamp-5">{a.story}</p>
          <StorySource story={a} className="mt-2 text-white/75" />
          <div className="mt-auto flex flex-wrap items-center gap-3 pt-6">
            <PlayButton tracks={a.tracks} label={a.name} className="shadow-black/30" />
            <FollowButton key={a.slug} slug={a.slug} name={a.name} initial={a.following} />
            {artists.length > 1 && (
              <div className="ml-auto flex items-center gap-2">
                <button type="button" aria-label="Previous artist" onClick={() => go(-1)} className={arrow}><ChevronLeft className="size-5" /></button>
                <button type="button" aria-label="Next artist" onClick={() => go(1)} className={arrow}><ChevronRight className="size-5" /></button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Wikipedia's licence asks for a link wherever its words or photos are shown. */
export function StorySource({ story, className }: { story: Pick<ArtistStory, "source" | "photoPage">; className?: string }) {
  if (!story.source) return null;
  const link = "underline underline-offset-2 hover:no-underline";
  return (
    <p className={cn("text-xs", className)}>
      Story from <a href={story.source} target="_blank" rel="noreferrer" className={link}>Wikipedia</a> (CC BY-SA)
      {story.photoPage && <>, <a href={story.photoPage} target="_blank" rel="noreferrer" className={link}>photo credit</a></>}
    </p>
  );
}
