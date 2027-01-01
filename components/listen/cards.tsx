import Link from "next/link";

import { Cover } from "@/components/cover";
import { PlayButton } from "@/components/artists/play-button";
import type { ArtistPick, Mix } from "@/lib/music/home";
import { posterColors } from "@/lib/poster-colors";

const PLAY = "absolute right-2 bottom-2 size-12 translate-y-2 opacity-0 transition duration-200 focus-visible:translate-y-0 focus-visible:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100";

/** A playlist made for this listener, with a cover of its own. */
export function MixCard({ mix }: { mix: Mix }) {
  const [from, to] = posterColors(mix.id);
  const [a, b] = mix.tracks;
  return (
    <div className="group w-42 shrink-0 rounded-xl p-2 transition-colors hover:bg-card sm:w-48 sm:p-3 lg:w-52">
      <div className="relative aspect-square overflow-hidden rounded-lg shadow-lift" style={{ background: `linear-gradient(150deg, ${from}, ${to})` }}>
        <div aria-hidden="true">
          {b && <Cover title={b.title} src={b.thumbnailUrl ?? undefined} sizes="120px" className="absolute -right-[14%] bottom-[10%] w-[56%] rotate-12 rounded-md opacity-90 shadow-xl" />}
          {a && <Cover title={a.title} src={a.thumbnailUrl ?? undefined} sizes="140px" className="absolute bottom-[-8%] left-[16%] w-[60%] -rotate-6 rounded-md shadow-xl" />}
        </div>
        <p className="absolute inset-x-3 top-3 line-clamp-2 text-xl leading-[1.05] font-extrabold tracking-tight text-white sm:text-2xl">{mix.title.replace(/ Mix$/, "")}</p>
        <PlayButton tracks={mix.tracks} size="md" label={mix.title} className={PLAY} />
      </div>
      <p className="mt-2.5 truncate text-sm font-semibold text-foreground">{mix.title}</p>
      <p className="line-clamp-2 text-xs text-muted-foreground">{mix.subtitle}</p>
    </div>
  );
}

export function ArtistCircle({ artist }: { artist: ArtistPick }) {
  return (
    <div className="group relative w-34 shrink-0 rounded-xl p-2 text-center transition-colors hover:bg-card sm:w-44 sm:p-3">
      <div className="relative">
        <Cover title={artist.name} src={artist.image ?? undefined} sizes="160px" className="rounded-full shadow-lift" />
        <PlayButton tracks={artist.tracks} size="md" label={artist.name} className={`z-10 ${PLAY}`} />
      </div>
      <Link href={`/dashboard/artists/${artist.slug}`} prefetch={false} className="mt-2.5 block truncate text-sm font-semibold text-foreground after:absolute after:inset-0">{artist.name}</Link>
      <p className="truncate text-xs text-muted-foreground">{artist.genre ?? "Artist"}</p>
    </div>
  );
}
