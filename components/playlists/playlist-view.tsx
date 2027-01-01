import { PlayButton } from "@/components/artists/play-button";
import { TrackRow } from "@/components/artists/track-row";
import { Cover } from "@/components/cover";
import { MusicHeader } from "@/components/music-header";
import type { editorialPlaylist } from "@/lib/music/artists";
import { posterGradient } from "@/lib/poster-colors";

/** An editorial playlist: header + playable track list. */
export function PlaylistView({ playlist }: { playlist: NonNullable<ReturnType<typeof editorialPlaylist>> }) {
  return (
    <div className="space-y-4">
      <MusicHeader
        background={playlist.cover ? `url(${JSON.stringify(playlist.cover)})` : posterGradient(playlist.id)}
        art={<Cover title={playlist.title} src={playlist.cover ?? undefined} sizes="224px" className="rounded-lg" />}
        kind="Playlist"
        title={<h1>{playlist.title}</h1>}
        detail={`${playlist.subtitle} · ${playlist.tracks.length} songs`}
        actions={<PlayButton tracks={playlist.tracks} />}
      />
      <div className="space-y-0.5">
        {playlist.tracks.map((track, i) => (
          <TrackRow key={track.id} track={track} index={i} queue={playlist.tracks} />
        ))}
      </div>
    </div>
  );
}
