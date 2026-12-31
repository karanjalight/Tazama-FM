import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AddVehicleDialog } from "@/components/business/transport/add-vehicle-dialog";
import { FleetTable } from "@/components/business/transport/fleet-table";
import { SetupNeeded } from "@/components/business/transport/transport-dashboard";
import { computeAdAnalytics } from "@/lib/business/ad-analytics";
import { loadAdContext } from "@/lib/business/ad-context";
import { getBusinessViewer } from "@/lib/business/viewer";
import { isTransportSchemaReady, listFleet, listRoutes } from "@/lib/transport/queries";

export const metadata: Metadata = { title: "Vehicles — Business Dashboard" };

export default async function FleetPage({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");
  if (viewer.vertical === "advertiser") redirect("/business/dashboard");
  if (viewer.vertical !== "transport") redirect("/business/branches");
  if (!(await isTransportSchemaReady())) return <SetupNeeded />;

  const [{ add }, fleet, routes, ads] = await Promise.all([
    searchParams,
    listFleet(viewer),
    listRoutes(viewer.businessId),
    loadAdContext(viewer).then((ctx) => computeAdAnalytics(ctx, { range: "Last 30 days" })),
  ]);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Vehicles</h1>
          <p className="mt-1 text-sm text-muted-foreground">Every vehicle has its own screen, playlist and passenger code.</p>
        </div>
        {viewer.role !== "manager" && <AddVehicleDialog key={add ?? ""} routes={routes} defaultOpen={add === "1"} />}
      </header>
      {fleet.length ? <FleetTable vehicles={fleet} revenue={Object.fromEntries(ads.byLocation.map((l) => [l.id, l.revenue]))} /> : <p className="text-sm text-muted-foreground">No vehicles yet.</p>}
    </div>
  );
}
