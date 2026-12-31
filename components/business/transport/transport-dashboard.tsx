import Link from "next/link";
import { CheckCircle2, Circle, Clapperboard, Coins, Users, UsersRound } from "lucide-react";

import { formatCount, formatKes } from "@/components/business/advertisements/format";
import { PendingAdsNotice } from "@/components/business/network/pending-ads-notice";
import { TopGenres } from "@/components/business/transport/top-genres";
import { VehicleTiles } from "@/components/business/transport/vehicle-tiles";
import { DayChart } from "@/components/business/day-chart";
import { HeroPanel, heroButton } from "@/components/business/visual/hero-panel";
import { MatatuArt, heroMatatu } from "@/components/business/visual/matatu-art";
import { NowPlayingBar } from "@/components/business/visual/now-playing-bar";
import { Equalizer } from "@/components/brand/equalizer";
import { StatTile, type StatItem } from "@/components/business/stat-tile";
import { computeAdAnalytics, computeLiveAdStatus } from "@/lib/business/ad-analytics";
import { loadAdContext } from "@/lib/business/ad-context";
import { TRANSPORT_SCHEMA_HINT, getPassengerStats, isTransportSchemaReady, listFleet, listRoutes } from "@/lib/transport/queries";
import type { BusinessViewer } from "@/lib/business/types";

const MAX_TILES = 6;

/** A sacco's overview. Passenger and play counts are real; revenue is an
 * estimate from real plays (lib/business/ad-estimates.ts) and labelled so. */
export async function TransportDashboard({ viewer }: { viewer: BusinessViewer }) {
  if (!(await isTransportSchemaReady())) return <SetupNeeded />;

  const [fleet, routes, ctx] = await Promise.all([listFleet(viewer), listRoutes(viewer.businessId), loadAdContext(viewer)]);
  const [passengers, ads, live] = await Promise.all([
    getPassengerStats(fleet.map((v) => v.branchId), 30),
    computeAdAnalytics(ctx, { range: "Last 30 days" }),
    computeLiveAdStatus(ctx),
  ]);
  const sum = (pick: (v: (typeof fleet)[number]) => number) => fleet.reduce((n, v) => n + pick(v), 0);
  const online = fleet.filter((v) => v.screensOnline > 0).length;

  const count = (n: number, one: string, many = `${one}s`) => `${formatCount(n)} ${n === 1 ? one : many}`;
  const stats: StatItem[] = [
    { key: "onboard", label: "On board now", value: formatCount(sum((v) => v.onBoard)), sublabel: "Phones connected", icon: Users, color: "blue" },
    { key: "today", label: "Passengers today", value: formatCount(sum((v) => v.passengersToday)), sublabel: `${formatCount(passengers.total)} in 30 days`, icon: UsersRound, color: "emerald" },
    { key: "plays", label: "Ad plays today", value: formatCount(live.totalPlaysToday), sublabel: `${formatCount(ads.totals.plays)} in 30 days`, icon: Clapperboard, color: "violet" },
    { key: "revenue", label: "Est. ad revenue", value: formatKes(ads.totals.revenue), sublabel: "Last 30 days", icon: Coins, color: "amber" },
  ];
  const busiest = [...fleet].sort((x, y) => y.onBoard - x.onBoard || y.screensOnline - x.screensOnline || y.passengersToday - x.passengersToday);
  const playing = busiest.filter((v) => v.nowPlaying);

  const steps = [
    { title: "Add a route", detail: "The number and where it runs.", href: "/business/routes", done: routes.length > 0 },
    { title: "Add a vehicle", detail: "Its plate, seats and route.", href: "/business/fleet?add=1", done: fleet.length > 0 },
    { title: "Connect its screen", detail: "Open Tazama on the screen and type the vehicle's code.", href: "/business/fleet", done: fleet.some((v) => v.lastSeenAt) },
    { title: "Get your first passenger", detail: "Passengers scan the code on the screen to join.", href: "/business/fleet", done: passengers.total > 0 },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <HeroPanel
          eyebrow={viewer.businessName}
          title="Your fleet today"
          text={
            fleet.length
              ? `${formatCount(online)} of ${count(fleet.length, "vehicle")} online across ${count(routes.length, "route")}.`
              : "Add your first vehicle to put music, passenger requests and paid ads on its screen."
          }
          action={viewer.role !== "manager" && <Link href="/business/fleet?add=1" className={heroButton}>Add vehicle</Link>}
          meta={playing.length > 0 && <><Equalizer bars={4} barClassName="bg-white" />Music on in {count(playing.length, "vehicle")}</>}
          art={<MatatuArt code={busiest[0]?.route?.code ?? routes[0]?.code} className={heroMatatu} />}
        />
        <DayChart title="Passengers connected" noun="passengers" days={passengers.days.map((d) => ({ date: d.date, value: d.passengers }))} total={passengers.total} />
      </div>

      {viewer.role !== "manager" && <PendingAdsNotice businessId={viewer.businessId} />}

      {viewer.role !== "manager" && steps.some((s) => !s.done) && (
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="text-base font-semibold text-foreground">Get your first vehicle on the road</h2>
          <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <li key={s.title} className="flex gap-2.5">
                {s.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                <div className="text-sm">
                  {s.done ? (
                    <p className="text-muted-foreground">{s.title}<span className="sr-only"> (done)</span></p>
                  ) : (
                    <Link href={s.href} className="font-medium text-foreground underline-offset-4 hover:underline">{s.title}</Link>
                  )}
                  {!s.done && <p className="mt-0.5 text-muted-foreground">{s.detail}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map((stat, i) => <StatTile key={stat.key} stat={stat} delayMs={i * 40} />)}
      </div>

      {fleet.length > 0 && (
        <div className="grid items-start gap-6 pt-2 xl:grid-cols-[minmax(0,1fr)_23rem]">
          <section>
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-xl font-bold tracking-tight text-foreground">Vehicles</h2>
              <Link href="/business/fleet" className="text-sm font-medium text-muted-foreground hover:text-foreground">See all {fleet.length}</Link>
            </div>
            <VehicleTiles vehicles={busiest.slice(0, MAX_TILES)} />
          </section>
          <TopGenres genres={passengers.genres} days={30} />
        </div>
      )}

      {playing[0]?.nowPlaying && (
        <NowPlayingBar track={playing[0].nowPlaying} place={playing[0].name} others={playing.length - 1} href={`/business/fleet/${playing[0].slug}`} />
      )}
    </div>
  );
}

export function SetupNeeded() {
  return (
    <section className="rounded-2xl border border-border bg-card p-6">
      <h1 className="text-xl font-semibold text-foreground">One database update to go</h1>
      <p className="mt-2 text-sm text-muted-foreground">{TRANSPORT_SCHEMA_HINT}</p>
    </section>
  );
}
