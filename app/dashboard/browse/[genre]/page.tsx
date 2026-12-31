import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PlayButton } from "@/components/artists/play-button";
import { Cover } from "@/components/cover";
import { MusicHeader } from "@/components/music-header";
import { posterGradient } from "@/lib/poster-colors";
import { GenreTracks } from "@/components/browse/genre-tracks";
import { getGenre, GENRE_VALUES } from "@/lib/genres";
import { getCachedTracksByGenre } from "@/lib/tracks";

// Reflect the live catalog (it grows as genres are seeded) rather than baking
// tracks at build time.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ genre: string }>;
}): Promise<Metadata> {
  const { genre } = await params;
  const g = getGenre(genre);
  return { title: g ? g.label : "Browse" };
}

export default async function GenrePage({
  params,
}: {
  params: Promise<{ genre: string }>;
}) {
  const { genre } = await params;
  if (!GENRE_VALUES.includes(genre)) notFound();

  const label = getGenre(genre)?.label ?? genre;
  const initial = await getCachedTracksByGenre(genre, 24);

  return (
    <div className="space-y-4">
      <MusicHeader
        background={posterGradient(genre)}
        art={<Cover title={label} src={initial[0]?.thumbnailUrl ?? undefined} sizes="224px" className="rounded-lg" />}
        kind="Genre"
        title={<h1>{label}</h1>}
        actions={initial.length > 0 && <PlayButton tracks={initial} />}
      />

      <GenreTracks genre={genre} initial={initial} />
    </div>
  );
}
