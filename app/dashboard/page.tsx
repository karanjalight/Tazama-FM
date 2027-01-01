import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { BusinessPanel } from "@/components/dashboard/business-panel";
import { LiveNowRail } from "@/components/dashboard/live-now-rail";
import { QuickPicks } from "@/components/dashboard/quick-picks";
import { TrackCard } from "@/components/dashboard/track-card";
import { ArtistCircle, MixCard } from "@/components/listen/cards";
import { Hero } from "@/components/listen/hero";
import { RefreshButton } from "@/components/listen/refresh-button";
import { Shelf } from "@/components/listen/shelf";
import { Trending } from "@/components/listen/trending";
import { firstName, getCurrentProfile, type BusinessInfo } from "@/lib/auth/profile";
import { DEFAULT_GENRES } from "@/lib/genres";
import { buildHome, chartRegion, recordShown } from "@/lib/music/home";
import { getListener } from "@/lib/music/listener";
import { greeting, localTime, moodFor, type Mood } from "@/lib/music/moods";
import { fillThinGenres, refreshMusic } from "@/lib/music/refresh";
import { listPlaylists } from "@/lib/playlists/store";
import { facesIn } from "@/lib/live/store";
import { getLiveRooms } from "@/lib/rooms/queries";
import type { Track } from "@/lib/tracks";

export const metadata: Metadata = { title: "Home" };
// Room for the new-music refresh that runs after the page is sent.
export const maxDuration = 60;

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const isBusiness = profile.accountType === "business";
  const name = isBusiness ? (profile.business?.businessName ?? profile.fullName) : firstName(profile.fullName);
  const h = await headers();
  const { hour, day } = localTime(new Date(), h.get("x-vercel-ip-timezone") ?? "Africa/Nairobi");
  const mood = moodFor(hour, day);

  // No <Suspense> around the feed: in this Next version, refreshing a streamed
  // page in place ("New songs") stays pending for good about half the time.
  return (
    <div className="relative isolate space-y-6">
      <div
        aria-hidden="true"
        className="absolute -inset-x-4 -top-4 -z-10 h-96 opacity-40 sm:-inset-x-6 md:-top-18 lg:-inset-x-8 dark:opacity-60"
        style={{ background: `linear-gradient(to bottom, ${mood.colors[0]}, transparent)` }}
      />
      <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
        {greeting(hour)}, {name}
      </h1>
      <Feed
        userId={profile.id}
        genres={profile.genrePreferences.length ? profile.genrePreferences : DEFAULT_GENRES}
        region={chartRegion(h.get("x-vercel-ip-country"))}
        mood={mood}
        business={isBusiness ? profile.business : undefined}
      />
    </div>
  );
}

async function Feed({ userId, genres, region, mood, business }: { userId: string; genres: string[]; region: string; mood: Mood; business?: BusinessInfo }) {
  // A new seed each time is what makes every visit different.
  const seed = crypto.randomUUID();
  const listen = () => getListener(userId, genres, { region, seed, mood: mood.genres });
  const [first, rooms, playlists, filled] = await Promise.all([
    listen(),
    getLiveRooms(12),
    listPlaylists(userId),
    Promise.race([fillThinGenres(genres), new Promise<false>((done) => setTimeout(() => done(false), 3000))]),
  ]);
  const me = filled ? await listen() : first;
  const home = buildHome(me);
  const faces = await facesIn(userId, rooms);
  after(async () => {
    await Promise.all([recordShown(userId, home.shown), refreshMusic(home.refresh)]);
  });

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        {home.lead.length > 0 && <Hero mood={mood} tracks={home.lead} />}
        <QuickPicks playlists={playlists} mixes={home.mixes} />
      </div>

      <Trending charts={home.charts} />

      <Songs title="New to you" subtitle="Songs you haven’t played yet, picked for your taste" tracks={home.discover} action={<RefreshButton label="New songs" />} />

      {home.mixes.length > 0 && (
        <Shelf title="Your mixes" subtitle="Made for you, and different every time">
          {home.mixes.map((m) => <MixCard key={m.id} mix={m} />)}
        </Shelf>
      )}

      <Songs title="Fresh releases" subtitle="Out in the last three months" tracks={home.releases} />
      {home.because.map((r) => <Songs key={r.id} {...r} />)}

      {home.artists.length >= 4 && (
        <Shelf title="Artists for you">
          {home.artists.map((a) => <ArtistCircle key={a.name} artist={a} />)}
        </Shelf>
      )}

      <Songs title="Throwbacks" subtitle="The ones you still know every word to" tracks={home.throwbacks} />
      <Songs title="Press play and leave it" subtitle="Long DJ sets in your sounds" tracks={home.sets} />

      {rooms.length > 0 && <LiveNowRail rooms={rooms} faces={faces} />}
      {business && <BusinessPanel businessName={business.businessName} industry={business.industry} />}
    </div>
  );
}

function Songs({ title, subtitle, tracks, action }: { title: string; subtitle?: string; tracks: Track[]; action?: React.ReactNode }) {
  if (tracks.length === 0) return null;
  return (
    <Shelf title={title} subtitle={subtitle} action={action}>
      {tracks.map((t) => <TrackCard key={t.id} track={t} queue={tracks} />)}
    </Shelf>
  );
}
