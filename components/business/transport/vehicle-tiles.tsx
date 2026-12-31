import Link from "next/link";

import { Equalizer } from "@/components/brand/equalizer";
import { ScreenStatus } from "@/components/business/transport/fleet-table";
import { RoutePoster } from "@/components/business/visual/route-poster";
import type { FleetVehicle } from "@/lib/transport/types";

export function VehicleTiles({ vehicles }: { vehicles: FleetVehicle[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-7 lg:grid-cols-3">
      {vehicles.map((v) => (
        <li key={v.branchId}>
          <Link href={`/business/fleet/${v.slug}`} className="group block">
            <div className="relative overflow-hidden rounded-3xl">
              <RoutePoster code={v.route?.code ?? null} className="transition-transform duration-300 group-hover:scale-[1.03]" />
              {v.nowPlaying && (
                <span className="absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-black/55 backdrop-blur">
                  <Equalizer bars={3} barClassName="bg-white" />
                </span>
              )}
            </div>
            <p className="mt-3 truncate font-semibold text-foreground">{v.name}</p>
            <p className="truncate text-sm text-muted-foreground">
              {v.nowPlaying?.title ?? (v.route ? `${v.route.origin} – ${v.route.destination}` : "No route")}
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              <ScreenStatus vehicle={v} />
              {v.onBoard > 0 && <span>{v.onBoard} on board</span>}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
