import Link from "next/link";
import { BusFront, CheckCircle2, Circle, Clapperboard, Coins, Signal, Users, UsersRound } from "lucide-react";

import { formatCount, formatKes } from "@/components/business/advertisements/format";
import { PendingAdsNotice } from "@/components/business/network/pending-ads-notice";
import { FleetTable } from "@/components/business/transport/fleet-table";
import { TopGenres } from "@/components/business/transport/top-genres";
import { StatTile, type StatItem } from "@/components/business/stat-tile";
import { buttonVariants } from "@/components/ui/button";
import { computeAdAnalytics, computeLiveAdStatus } from "@/lib/business/ad-analytics";
import { loadAdContext } from "@/lib/business/ad-context";
import { TRANSPORT_SCHEMA_HINT, getPassengerStats, isTransportSchemaReady, listFleet, listRoutes } from "@/lib/transport/queries";
import type { BusinessViewer } from "@/lib/business/types";

const MAX_ROWS = 10;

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

  const stats: StatItem[] = [
    { key: "vehicles", label: "Vehicles", value: formatCount(fleet.length), sublabel: `${routes.length} ${routes.length === 1 ? "route" : "routes"}`, icon: BusFront, color: "violet" },
    { key: "online", label: "Vehicles online", value: formatCount(online), sublabel: "Screen checked in just now", icon: Signal, color: "emerald" },
    { key: "onboard", label: "On board now", value: formatCount(sum((v) => v.onBoard)), sublabel: "Phones connected", icon: Users, color: "blue" },
    { key: "today", label: "Passengers today", value: formatCount(sum((v) => v.passengersToday)), sublabel: `${formatCount(passengers.total)} in 30 days`, icon: UsersRound, color: "pink" },
    { key: "plays", label: "Ad plays today", value: formatCount(live.totalPlaysToday), sublabel: `${formatCount(ads.totals.plays)} in 30 days`, icon: Clapperboard, color: "rose" },
    { key: "revenue", label: "Est. ad revenue", value: formatKes(ads.totals.revenue), sublabel: "Last 30 days", icon: Coins, color: "amber" },
  ];

  const steps = [
    { title: "Add a route", detail: "The number and where it runs.", href: "/business/routes", done: routes.length > 0 },
    { title: "Add a vehicle", detail: "Its plate, seats and route.", href: "/business/fleet?add=1", done: fleet.length > 0 },
    { title: "Connect its screen", detail: "Open Tazama on the screen and type the vehicle's code.", href: "/business/fleet", done: fleet.some((v) => v.lastSeenAt) },
    { title: "Get your first passenger", detail: "Passengers scan the code on the screen to join.", href: "/business/fleet", done: passengers.total > 0 },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Your fleet today</h1>
          <p className="mt-1 text-sm text-muted-foreground">{viewer.businessName}</p>
        </div>
        {viewer.role !== "manager" && (
          <Link href="/business/fleet?add=1" className={buttonVariants({ variant: "brand", size: "lg" })}>Add vehicle</Link>
        )}
      </header>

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

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {stats.map((stat, i) => <StatTile key={stat.key} stat={stat} delayMs={i * 40} />)}
      </div>

      {fleet.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-foreground">Vehicles</h2>
            {fleet.length > MAX_ROWS && (
              <Link href="/business/fleet" className="text-sm font-medium text-muted-foreground hover:text-foreground">See all {fleet.length}</Link>
            )}
          </div>
          <FleetTable
            vehicles={[...fleet].sort((a, b) => b.onBoard - a.onBoard || b.screensOnline - a.screensOnline).slice(0, MAX_ROWS)}
            revenue={Object.fromEntries(ads.byLocation.map((l) => [l.id, l.revenue]))}
          />
        </section>
      )}

      {passengers.total > 0 && <TopGenres genres={passengers.genres} days={30} />}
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
