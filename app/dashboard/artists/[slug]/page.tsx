import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";

import { ArtistCard } from "@/components/artists/artist-card";
import { ArtistHero } from "@/components/artists/artist-hero";
import { PlaylistCard } from "@/components/artists/playlist-card";
import { PopularTracks } from "@/components/artists/popular-tracks";
import { StorySource } from "@/components/artists/spotlight";
import { TrackCard } from "@/components/dashboard/track-card";
import { Shelf } from "@/components/listen/shelf";
import { getCurrentProfile } from "@/lib/auth/profile";
import { genreLabel } from "@/lib/genres";
import { artistIndex, type Artist } from "@/lib/music/artist-index";
import { artistPlaylists, artistStats, similarArtists, toCard, toStory } from "@/lib/music/artists";
import { getCatalog, reloadCatalog } from "@/lib/music/catalog";
import { chartRegion } from "@/lib/music/home";
import { getFollows } from "@/lib/music/listener";
import { moreFrom, refreshArtists } from "@/lib/music/refresh";
import { learnAbout } from "@/lib/music/stories";

export const maxDuration = 60;

const find = async (slug: string): Promise<Artist | undefined> => artistIndex(await getCatalog()).bySlug.get(slug);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return { title: (await find((await params).slug))?.name ?? "Artist" };
}

export default async function ArtistProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, profile, h] = await Promise.all([params, getCurrentProfile(), headers()]);
  if (!profile) redirect("/login");
  let artist = await find(slug);
  if (!artist) notFound();

  // Hardly any songs yet: give a top-up a moment before showing a bare page.
  if (artist.songs.length < 4) {
    await Promise.race([moreFrom(artist), new Promise((done) => setTimeout(done, 2500))]);
    artist = (await find(slug)) ?? artist;
  }
  const catalog = await getCatalog();
  const follows = await getFollows(profile.id);
  const a = artist;
  after(async () => {
    if (!a.facts && (await learnAbout([a]))) await reloadCatalog();
    await refreshArtists([a.key]);
  });

  const story = toStory(a, { follows }, true);
  const queue = a.songs.map((s) => s.track);
  const latest = a.songs.filter((s) => s.publishedAt !== null).sort((x, y) => y.publishedAt! - x.publishedAt!).slice(0, 14).map((s) => s.track);
  const features = a.features.slice(0, 14).map((s) => s.track);
  const similar = similarArtists(catalog, a, crypto.randomUUID());

  return (
    <div className="space-y-10">
      <ArtistHero artist={story} tracks={queue} stats={artistStats(a, chartRegion(h.get("x-vercel-ip-country")))} />

      <div className="grid gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <PopularTracks tracks={queue} />
        <section aria-label="Their story" className="self-start rounded-2xl bg-card p-5 sm:p-6">
          <h2 className="text-xl font-bold tracking-tight text-foreground">Their story</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-foreground/85">{story.story}</p>
          <StorySource story={story} className="mt-3 text-muted-foreground" />
          {a.tags.length > 0 && (
            <p className="mt-5 flex flex-wrap gap-2">
              {a.tags.map((t) => <Link key={t} href={`/dashboard/browse/${t}`} className="rounded-full bg-foreground/8 px-3.5 py-1.5 text-sm font-semibold text-foreground hover:bg-foreground/15">{genreLabel(t)}</Link>)}
            </p>
          )}
        </section>
      </div>

      <Shelf title="Playlists" subtitle={`Ways into ${a.name}`}>
        {artistPlaylists(a).map((p) => <PlaylistCard key={p.id} playlist={p} />)}
      </Shelf>
      {latest.length >= 4 && <Shelf title="Latest releases">{latest.map((t) => <TrackCard key={t.id} track={t} queue={latest} />)}</Shelf>}
      {features.length > 0 && <Shelf title="Also on" subtitle="Songs they appear on">{features.map((t) => <TrackCard key={t.id} track={t} queue={features} />)}</Shelf>}
      {similar.length > 0 && <Shelf title="Keep exploring" subtitle={`If you like ${a.name}`}>{similar.map((b) => <ArtistCard key={b.slug} artist={toCard(b)} />)}</Shelf>}
    </div>
  );
}
