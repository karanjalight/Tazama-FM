import Link from "next/link";

import { StorySource } from "@/components/artists/spotlight";
import { PlayButton } from "@/components/artists/play-button";
import { Cover } from "@/components/cover";
import type { ArtistStory } from "@/lib/music/artists";

/** A few sentences about an artist, with their music one tap away. */
export function StoryCard({ artist }: { artist: ArtistStory }) {
  return (
    <article className="flex w-76 shrink-0 flex-col overflow-hidden rounded-xl bg-card sm:w-88">
      <div className="relative">
        <Cover title={artist.name} src={artist.image ?? undefined} sizes="352px" className="aspect-16/10 rounded-none" />
        <PlayButton tracks={artist.tracks} size="md" label={artist.name} className="absolute right-4 -bottom-6" />
      </div>
      <div className="flex flex-1 flex-col p-4 pt-5">
        <h3 className="pr-14 text-lg leading-tight font-bold text-foreground"><Link href={`/dashboard/artists/${artist.slug}`} className="hover:underline">{artist.name}</Link></h3>
        <p className="mt-2 line-clamp-5 text-sm leading-relaxed text-muted-foreground">{artist.story}</p>
        <StorySource story={artist} className="mt-auto pt-3 text-muted-foreground" />
      </div>
    </article>
  );
}
