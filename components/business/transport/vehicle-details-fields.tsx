"use client";

import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { DEFAULT_SEATS, VEHICLE_TYPES, routeLabel, type VehicleType } from "@/lib/transport/fleet-rules";
import { Input } from "@/components/ui/input";
import type { TransportRoute } from "@/lib/transport/types";

const NO_ROUTE = "No route yet";

export interface VehicleDetails {
  vehicleType: VehicleType;
  seats: string;
  routeId: string | null;
}

/** Type, seats and route: shared by the add dialog and the vehicle page. */
export function VehicleDetailsFields({
  value,
  onChange,
  routes,
}: {
  value: VehicleDetails;
  onChange: (next: VehicleDetails) => void;
  routes: TransportRoute[];
}) {
  const current = routes.find((r) => r.id === value.routeId);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="vehicle-type">Type</Label>
        <Select
          id="vehicle-type"
          items={VEHICLE_TYPES}
          value={value.vehicleType}
          onValueChange={(t) => onChange({ ...value, vehicleType: t as VehicleType, seats: String(DEFAULT_SEATS[t as VehicleType]) })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="vehicle-seats">Seats</Label>
        <Input
          id="vehicle-seats"
          type="number"
          inputMode="numeric"
          min={1}
          max={120}
          value={value.seats}
          onChange={(e) => onChange({ ...value, seats: e.target.value })}
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="vehicle-route">Route</Label>
        <Select
          id="vehicle-route"
          items={[NO_ROUTE, ...routes.map(routeLabel)]}
          value={current ? routeLabel(current) : NO_ROUTE}
          onValueChange={(label) => onChange({ ...value, routeId: routes.find((r) => routeLabel(r) === label)?.id ?? null })}
        />
      </div>
    </div>
  );
}
