import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { ArtistCard } from "@/components/artists/artist-card";
import { ArtistExplorer, ArtistFinder } from "@/components/artists/explorer";
import { PlaylistCard } from "@/components/artists/playlist-card";
import { Spotlight } from "@/components/artists/spotlight";
import { StoryCard } from "@/components/artists/story-card";
import { Shelf } from "@/components/listen/shelf";
import { getCurrentProfile } from "@/lib/auth/profile";
import { DEFAULT_GENRES } from "@/lib/genres";
import { buildArtists, exploreArtists } from "@/lib/music/artists";
import { chartRegion } from "@/lib/music/home";
import { getListener } from "@/lib/music/listener";
import { refreshArtists } from "@/lib/music/refresh";

export const metadata: Metadata = { title: "Artists" };
// Room to look up artists' stories after the page is sent.
export const maxDuration = 60;

export default async function ArtistsPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  // A new seed each time is what brings other faces on every visit.
  const seed = crypto.randomUUID();
  const region = chartRegion((await headers()).get("x-vercel-ip-country"));
  const me = await getListener(profile.id, profile.genrePreferences.length ? profile.genrePreferences : DEFAULT_GENRES, { region, seed });
  const home = buildArtists(me);
  after(() => refreshArtists(home.curious));

  const [first, second, ...shelves] = home.shelves;
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Artists</h1>
      <ArtistFinder>
        <div className="space-y-10">
          <Spotlight artists={home.spotlights} />
          {[first, second].map((s) => s && <ArtistShelf key={s.id} {...s} />)}
          {home.stories.length >= 3 && (
            <Shelf title="Short stories" subtitle="Who they are and where they came from">
              <div className="flex gap-4 px-2 py-1 sm:px-3">{home.stories.map((a) => <StoryCard key={a.slug} artist={a} />)}</div>
            </Shelf>
          )}
          {home.playlists.length > 0 && (
            <Shelf title="Playlists from artists" subtitle="The essentials, or a radio that changes every day">
              {home.playlists.map((p) => <PlaylistCard key={p.id} playlist={p} />)}
            </Shelf>
          )}
          {shelves.map((s) => <ArtistShelf key={s.id} {...s} />)}
          <ArtistExplorer genres={home.genres} first={exploreArtists(me.catalog, { seed, page: 0 })} seed={seed} />
        </div>
      </ArtistFinder>
    </div>
  );
}

function ArtistShelf({ title, subtitle, artists }: { title: string; subtitle?: string; artists: React.ComponentProps<typeof ArtistCard>["artist"][] }) {
  return <Shelf title={title} subtitle={subtitle}>{artists.map((a) => <ArtistCard key={a.slug} artist={a} />)}</Shelf>;
}
