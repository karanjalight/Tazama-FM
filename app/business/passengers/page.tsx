import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { HorizontalBars } from "@/components/business/analytics/charts/horizontal-bars";
import { DayBars } from "@/components/business/day-bars";
import { TopGenres } from "@/components/business/transport/top-genres";
import { SetupNeeded } from "@/components/business/transport/transport-dashboard";
import { getBusinessViewer } from "@/lib/business/viewer";
import { getPassengerStats, isTransportSchemaReady, listFleet } from "@/lib/transport/queries";

export const metadata: Metadata = { title: "Passengers — Business Dashboard" };

const DAYS = 30;

export default async function PassengersPage() {
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");
  if (viewer.vertical !== "transport") redirect("/business/dashboard");
  if (!(await isTransportSchemaReady())) return <SetupNeeded />;

  const fleet = await listFleet(viewer);
  const stats = await getPassengerStats(fleet.map((v) => v.branchId), DAYS);
  const busiest = fleet
    .map((v) => ({ id: v.branchId, name: v.name, value: stats.byBranch[v.branchId] ?? 0 }))
    .filter((v) => v.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Passengers</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          People who joined a vehicle from their phone. Each phone counts once per vehicle per day, so this is lower than everyone who rode.
        </p>
      </header>
      <DayBars
        title="Passengers connected"
        noun="passengers"
        days={stats.days.map((d) => ({ date: d.date, value: d.passengers }))}
        total={stats.total}
      />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <TopGenres genres={stats.genres} days={DAYS} />
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-4 text-base font-semibold text-foreground">Busiest vehicles</h2>
          {busiest.length ? <HorizontalBars items={busiest} /> : <p className="text-sm text-muted-foreground">No passengers yet.</p>}
        </section>
      </div>
    </div>
  );
}
