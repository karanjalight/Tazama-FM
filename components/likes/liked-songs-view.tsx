"use client";

import * as React from "react";
import { Heart } from "lucide-react";

import { PlayButton } from "@/components/artists/play-button";
import { TrackRow } from "@/components/artists/track-row";
import { useLikes } from "@/components/likes/likes-provider";
import { MusicHeader } from "@/components/music-header";
import type { LikedTrack } from "@/lib/likes/types";
import type { Track } from "@/lib/tracks";

/** A liked row → the catalog `Track` shape the player + rows expect. */
function toTrack(l: LikedTrack): Track {
  return {
    id: l.videoId,
    youtubeId: l.videoId,
    title: l.title,
    artist: l.artist,
    genre: "liked",
    thumbnailUrl: l.thumbnailUrl,
    isPlayable: true,
    durationSeconds: null,
  };
}

/**
 * The Liked Songs page body. Seeded from the server, but reads live liked state
 * so unliking a row removes it on the spot (no refresh).
 */
export function LikedSongsView({ initialLikes }: { initialLikes: LikedTrack[] }) {
  const { isLiked } = useLikes();

  // Newest-first order from the server, minus anything unliked this session.
  const tracks = React.useMemo(
    () => initialLikes.map(toTrack).filter((t) => isLiked(t.youtubeId)),
    [initialLikes, isLiked],
  );

  return (
    <div className="space-y-4">
      <MusicHeader
        background="linear-gradient(135deg, #e5342e, #fb923c)"
        art={
          <span className="grid aspect-square place-items-center rounded-lg bg-linear-135 from-brand to-orange-400">
            <Heart className="size-20 fill-white text-white" />
          </span>
        }
        kind="Playlist"
        title={<h1>Liked Songs</h1>}
        detail={`${tracks.length} ${tracks.length === 1 ? "song" : "songs"} you’ve saved`}
        actions={tracks.length > 0 && <PlayButton tracks={tracks} />}
      />

      {tracks.length > 0 ? (
        <div className="space-y-0.5">
          {tracks.map((track, i) => (
            <TrackRow
              key={track.youtubeId}
              track={track}
              index={i}
              queue={tracks}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <span className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand">
            <Heart className="size-6" />
          </span>
          <p className="text-sm font-medium text-foreground">No liked songs yet</p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
            Tap the heart on any track — in a list, on the player, or in a live
            room — and it’ll collect here.
          </p>
        </div>
      )}
    </div>
  );
}
