import Link from "next/link";
import { Heart } from "lucide-react";

import { PlayButton } from "@/components/artists/play-button";
import { Cover } from "@/components/cover";
import { genreLabel } from "@/lib/genres";
import type { PlaylistSummary } from "@/lib/playlists/types";
import { posterGradient } from "@/lib/poster-colors";
import type { Track } from "@/lib/tracks";

const MAX = 8;

/** The wide shortcuts under the greeting: liked songs, saved playlists, then genres to play. */
export function QuickPicks({ playlists, genres }: { playlists: PlaylistSummary[]; genres: { value: string; tracks: Track[] }[] }) {
  const saved = playlists.slice(0, 3);
  return (
    <ul className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
      <Pick
        href="/dashboard/liked"
        title="Liked Songs"
        art={<span className="grid size-full place-items-center bg-linear-135 from-brand to-orange-400 text-white"><Heart className="size-6 fill-current" /></span>}
      />
      {saved.map((p) => (
        <Pick key={p.id} href={`/dashboard/playlists/${p.id}`} title={p.name} art={<Cover title={p.name} src={p.cover ?? undefined} sizes="64px" className="size-full rounded-none" />} />
      ))}
      {genres.slice(0, MAX - 1 - saved.length).map((g) => (
        <Pick
          key={g.value}
          href={`/dashboard/browse/${g.value}`}
          title={genreLabel(g.value)}
          tracks={g.tracks}
          art={
            g.tracks[0]?.thumbnailUrl ? (
              <Cover title={genreLabel(g.value)} src={g.tracks[0].thumbnailUrl} sizes="64px" className="size-full rounded-none" />
            ) : (
              <span className="block size-full" style={{ background: posterGradient(g.value) }} />
            )
          }
        />
      ))}
    </ul>
  );
}

function Pick({ href, title, art, tracks }: { href: string; title: string; art: React.ReactNode; tracks?: Track[] }) {
  return (
    <li className="group relative flex h-14 items-center overflow-hidden rounded-md bg-foreground/8 transition-colors hover:bg-foreground/15 sm:h-16">
      <Link href={href} className="flex h-full min-w-0 flex-1 items-center gap-3">
        <span aria-hidden="true" className="aspect-square h-full shrink-0">{art}</span>
        <span className="line-clamp-2 min-w-0 pr-2 text-sm sm:group-hover:pr-12 leading-tight font-bold text-foreground sm:text-[15px]">{title}</span>
      </Link>
      {tracks && tracks.length > 0 && (
        <PlayButton
          tracks={tracks}
          size="sm"
          label={title}
          className="absolute right-2 hidden opacity-0 focus-visible:opacity-100 group-hover:opacity-100 sm:grid"
        />
      )}
    </li>
  );
}
