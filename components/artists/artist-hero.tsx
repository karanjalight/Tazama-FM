import { FollowButton } from "@/components/artists/follow-button";
import { PlayButton } from "@/components/artists/play-button";
import { Cover } from "@/components/cover";
import { MusicHeader } from "@/components/music-header";
import type { ArtistStory } from "@/lib/music/artists";
import { posterGradient } from "@/lib/poster-colors";
import type { Track } from "@/lib/tracks";

/** Top of an artist's page: their photo, real numbers, play and follow. */
export function ArtistHero({ artist, tracks, stats }: { artist: ArtistStory; tracks: Track[]; stats: { label: string; value: string }[] }) {
  return (
    <MusicHeader
      round
      background={artist.image ? `url(${JSON.stringify(artist.image)})` : posterGradient(artist.slug)}
      art={<Cover title={artist.name} src={artist.image ?? undefined} sizes="224px" priority className="rounded-full" />}
      kind={artist.genre ?? "Artist"}
      title={<h1>{artist.name}</h1>}
      detail={stats.map((s, i) => <span key={s.label} className="whitespace-nowrap">{i > 0 && ", "}<strong>{s.value}</strong> {s.label}</span>)}
      actions={<><PlayButton tracks={tracks} label={artist.name} /><FollowButton slug={artist.slug} name={artist.name} initial={artist.following} className="border-foreground/40 text-foreground hover:border-foreground aria-pressed:bg-foreground aria-pressed:text-background" /></>}
    />
  );
}
