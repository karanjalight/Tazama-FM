import Link from "next/link";

import { Cover } from "@/components/cover";
import type { ArtistCardData } from "@/lib/music/artists";
import { cn } from "@/lib/utils";

/** A round artist tile. `fill` stretches it to its grid cell. */
export function ArtistCard({ artist, fill }: { artist: ArtistCardData; fill?: boolean }) {
  return (
    <Link href={`/dashboard/artists/${artist.slug}`} prefetch={false} className={cn("group block rounded-xl p-2 text-center transition-colors hover:bg-foreground/6 sm:p-3", fill ? "w-full" : "w-34 shrink-0 sm:w-44")}>
      <Cover title={artist.name} src={artist.image ?? undefined} sizes="176px" className="rounded-full shadow-lift transition-transform duration-300 group-hover:scale-[1.03]" />
      <p className="mt-2.5 truncate text-sm font-semibold text-foreground">{artist.name}</p>
      <p className="truncate text-xs text-muted-foreground">{artist.genre ?? "Artist"}</p>
    </Link>
  );
}
