import Link from "next/link";

import { formatKes } from "@/components/business/advertisements/format";
import { RoutePoster } from "@/components/business/visual/route-poster";
import { routeLabel } from "@/lib/transport/fleet-rules";
import type { FleetVehicle } from "@/lib/transport/types";
import { cn } from "@/lib/utils";

export function ScreenStatus({ vehicle }: { vehicle: Pick<FleetVehicle, "screens" | "screensOnline" | "lastSeenAt"> }) {
  const [label, dot] =
    vehicle.screensOnline > 0
      ? ["Online", "bg-emerald-500"]
      : vehicle.screens === 0
        ? ["No screen", "bg-muted-foreground/40"]
        : vehicle.lastSeenAt
          ? ["Offline", "bg-amber-500"]
          : ["Not connected yet", "bg-muted-foreground/40"];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={cn("size-2 rounded-full", dot)} />
      {label}
    </span>
  );
}

/** `revenue` (estimated KES by vehicle) adds a column; leave it out to hide it. */
export function FleetTable({ vehicles, revenue }: { vehicles: FleetVehicle[]; revenue?: Record<string, number> }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      <table className="w-full min-w-3xl text-left text-sm">
        <thead className="border-b border-border text-xs text-muted-foreground">
          <tr>
            {["Vehicle", "Route", "Screen", "Now playing"].map((h) => (
              <th key={h} className="px-4 py-3 font-medium">{h}</th>
            ))}
            {["On board", "Today", ...(revenue ? ["Est. ad revenue, 30 days"] : [])].map((h) => (
              <th key={h} className="px-4 py-3 text-right font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {vehicles.map((v) => (
            <tr key={v.branchId} className="hover:bg-muted/40">
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <RoutePoster small code={v.route?.code ?? null} className="size-11 shrink-0" />
                  <div>
                    <Link href={`/business/fleet/${v.slug}`} className="font-medium text-foreground hover:underline">{v.name}</Link>
                    <p className="text-xs text-muted-foreground">{v.vehicleType}, {v.seats} seats</p>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3 text-muted-foreground">{v.route ? routeLabel(v.route) : "No route"}</td>
              <td className="px-4 py-3"><ScreenStatus vehicle={v} /></td>
              <td className="max-w-52 truncate px-4 py-3 text-muted-foreground">{v.nowPlaying?.title ?? "Nothing playing"}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">{v.onBoard}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">{v.passengersToday}</td>
              {revenue && <td className="px-4 py-3 text-right font-mono tabular-nums">{formatKes(revenue[v.branchId] ?? 0)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
