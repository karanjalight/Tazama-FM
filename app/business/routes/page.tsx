import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { RoutesWorkspace } from "@/components/business/transport/routes-workspace";
import { SetupNeeded } from "@/components/business/transport/transport-dashboard";
import { getBusinessViewer } from "@/lib/business/viewer";
import { getPassengerStats, isTransportSchemaReady, listFleet, listRoutes } from "@/lib/transport/queries";

export const metadata: Metadata = { title: "Routes — Business Dashboard" };

export default async function RoutesPage() {
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");
  if (viewer.vertical !== "transport") redirect("/business/dashboard");
  if (!(await isTransportSchemaReady())) return <SetupNeeded />;

  const [routes, fleet] = await Promise.all([listRoutes(viewer.businessId), listFleet(viewer)]);
  const stats = await getPassengerStats(fleet.map((v) => v.branchId), 30);
  const rows = routes.map((route) => {
    const vehicles = fleet.filter((v) => v.route?.id === route.id);
    return { ...route, vehicles: vehicles.length, passengers: vehicles.reduce((n, v) => n + (stats.byBranch[v.branchId] ?? 0), 0) };
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Routes</h1>
        <p className="mt-1 text-sm text-muted-foreground">Passenger totals follow each vehicle&apos;s current route.</p>
      </header>
      <RoutesWorkspace routes={rows} canEdit={viewer.role !== "manager"} />
    </div>
  );
}
