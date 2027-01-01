import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";

import { ArtistCard } from "@/components/artists/artist-card";
import { PlayButton } from "@/components/artists/play-button";
import { GenreTile } from "@/components/browse/genre-tile";
import { GenreTracks } from "@/components/browse/genre-tracks";
import { Cover } from "@/components/cover";
import { TrackCard } from "@/components/dashboard/track-card";
import { Shelf } from "@/components/listen/shelf";
import { MusicHeader } from "@/components/music-header";
import { getCurrentProfile } from "@/lib/auth/profile";
import { genrePhoto } from "@/lib/genre-photos";
import { GENRES, genreCacheKey, genreFamily, genreLabel, getGenre } from "@/lib/genres";
import { artistIndex } from "@/lib/music/artist-index";
import { toCard } from "@/lib/music/artists";
import { chartRegion } from "@/lib/music/home";
import { getListener } from "@/lib/music/listener";
import { DISCOVER, FOR_YOU, pick, rank } from "@/lib/music/rank";
import { refreshMusic } from "@/lib/music/refresh";

export const maxDuration = 60;
const DAY = 86_400_000;

export async function generateMetadata({ params }: { params: Promise<{ genre: string }> }): Promise<Metadata> {
  return { title: getGenre((await params).genre)?.label ?? "Browse" };
}

/** One genre, in an order of this listener's own that changes every visit. */
export default async function GenrePage({ params }: { params: Promise<{ genre: string }> }) {
  const genre = genreCacheKey((await params).genre);
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  // Sounds YouTube's topics gave us ("instrumental") have no entry of their own.
  const me = await getListener(profile.id, [...profile.genrePreferences, genre], { region: chartRegion((await headers()).get("x-vercel-ip-country")), seed: crypto.randomUUID() });
  const all = me.catalog.songs.filter((s) => s.tags.includes(genre));
  if (!getGenre(genre) && all.length === 0) notFound();

  const label = genreLabel(genre);
  const songs = all.filter((s) => s.kind === "song");
  const main = songs.filter((s) => s.tags.slice(0, 2).includes(genre));
  const list = pick(rank(main.length >= 12 ? main : songs, me, FOR_YOU), 96, 8, 0).map((s) => s.track);
  const recent = pick(rank(main.filter((s) => s.publishedAt !== null && me.now - s.publishedAt < 120 * DAY), me, DISCOVER), 14, 1, 0).map((s) => s.track);
  const sets = pick(rank(all.filter((s) => s.kind === "mix"), me, FOR_YOU), 10, 2, 0).map((s) => s.track);
  const artists = artistIndex(me.catalog).list.filter((a) => a.tags.slice(0, 2).includes(genre)).slice(0, 16);
  const nearby = GENRES.filter((g) => g.value !== genre && g.family && g.family === genreFamily(genre)).slice(0, 10);
  after(() => refreshMusic({ genres: [genre], channelIds: [] }));

  return (
    <div className="space-y-10">
      <MusicHeader
        background={`url(${genrePhoto(genre)})`}
        art={<Cover title={label} src={genrePhoto(genre)} sizes="224px" priority className="rounded-lg" />}
        kind="Genre"
        title={<h1>{label}</h1>}
        detail={songs.length > 0 ? `${songs.length} songs${artists.length ? ` by ${artists.slice(0, 3).map((a) => a.name).join(", ")} and more` : ""}` : undefined}
        actions={list.length > 0 && <PlayButton tracks={list} label={label} />}
      />
      {recent.length >= 5 && <Shelf title={`New in ${label}`} subtitle="Out in the last four months">{recent.map((t) => <TrackCard key={t.id} track={t} queue={recent} />)}</Shelf>}
      {artists.length >= 3 && <Shelf title={`Voices of ${label}`}>{artists.map((a) => <ArtistCard key={a.slug} artist={toCard(a)} />)}</Shelf>}
      <section aria-label="Songs" className="space-y-3">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">Songs</h2>
        <GenreTracks genre={genre} initial={list} offer={25} />
      </section>
      {sets.length >= 3 && <Shelf title="Long sets" subtitle="Press play and leave it">{sets.map((t) => <TrackCard key={t.id} track={t} queue={sets} />)}</Shelf>}
      {nearby.length > 0 && (
        <Shelf title="Sounds next door">
          <div className="flex gap-3 px-2 sm:px-3">{nearby.map((g) => <GenreTile key={g.value} value={g.value} label={g.label} className="w-44 shrink-0 sm:w-56" />)}</div>
        </Shelf>
      )}
    </div>
  );
}
