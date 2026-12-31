"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { setRoomVolume, updateBranchGenres } from "@/app/business/actions";
import { regenerateDevicePairingCode, registerDevice } from "@/app/business/locations/actions";
import { removeVehicle, updateVehicle } from "@/app/business/fleet/actions";
import { GenreChipPicker } from "@/components/business/genre-chip-picker";
import { VehicleDetailsFields, type VehicleDetails } from "@/components/business/transport/vehicle-details-fields";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/business/types";
import type { ManagedDevice } from "@/lib/business/device-queries";
import { VEHICLE_TYPES, type VehicleType } from "@/lib/transport/fleet-rules";
import type { TransportRoute, Vehicle } from "@/lib/transport/types";

const CARD = "rounded-2xl border border-border bg-card p-5";
const STATUS = { online: "Online", offline: "Offline", pending: "Not connected yet" } as const;

function useAction() {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const run = (action: () => Promise<ActionResult>, done: string, after?: () => void) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) return void toast.error(result.error);
      toast.success(done);
      if (after) after();
      else router.refresh();
    });
  return { pending, run };
}

export function VehicleScreens({ vehicle, roomId, devices }: { vehicle: Vehicle; roomId: string; devices: ManagedDevice[] }) {
  const { pending, run } = useAction();
  const branchId = vehicle.branchId;
  return (
    <section className={CARD}>
      <h2 className="text-base font-semibold text-foreground">Screens</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Open Tazama at /pair on the screen and type its code.</p>
      <ul className="mt-4 divide-y divide-border">
        {devices.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">{d.name}</p>
              <p className="text-sm text-muted-foreground">{STATUS[d.status]}</p>
            </div>
            {d.pairingCode ? (
              <span className="rounded-xl bg-muted px-4 py-2 font-mono text-2xl font-semibold tracking-widest text-foreground">{d.pairingCode}</span>
            ) : (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => run(() => regenerateDevicePairingCode({ branchId, deviceId: d.id }), "New code ready. The old screen is disconnected.")}
              >
                Replace screen
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        className="mt-3"
        disabled={pending}
        onClick={() => run(() => registerDevice({ branchId, roomId, kind: "screen", name: `${vehicle.plate} screen ${devices.length + 1}` }), "Screen added")}
      >
        Add a screen
      </Button>
    </section>
  );
}

export function VehicleSound({ branchId, genres, volume }: { branchId: string; genres: string[]; volume: number }) {
  const { pending, run } = useAction();
  const [level, setLevel] = React.useState(volume);
  const [house, setHouse] = React.useState(genres);
  return (
    <section className={CARD}>
      <h2 className="text-base font-semibold text-foreground">Sound</h2>
      <label htmlFor="volume" className="mt-4 flex justify-between text-sm font-medium text-foreground">
        Volume <span className="font-mono">{level}%</span>
      </label>
      <input
        id="volume"
        type="range"
        min={0}
        max={100}
        step={5}
        value={level}
        onChange={(e) => setLevel(Number(e.target.value))}
        className="mt-2 h-8 w-full accent-foreground"
      />
      <p className="text-xs text-muted-foreground">Used when the screen next starts. The crew can still change it with the remote.</p>
      <p className="mt-5 mb-2 text-sm font-medium text-foreground">Music when nobody has chosen</p>
      <GenreChipPicker value={house} onChange={setHouse} max={5} compact />
      <Button
        className="mt-4"
        disabled={pending || house.length === 0}
        onClick={() =>
          run(async () => {
            const saved = await setRoomVolume({ branchId, volume: level });
            return saved.ok ? updateBranchGenres({ branchId, genres: house }) : saved;
          }, "Sound saved")
        }
      >
        Save sound
      </Button>
    </section>
  );
}

export function VehicleSettings({ vehicle, routes }: { vehicle: Vehicle; routes: TransportRoute[] }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [confirming, setConfirming] = React.useState(false);
  const [details, setDetails] = React.useState<VehicleDetails>({
    vehicleType: VEHICLE_TYPES.find((t) => t === vehicle.vehicleType) ?? ("Bus" satisfies VehicleType),
    seats: String(vehicle.seats),
    routeId: vehicle.route?.id ?? null,
  });
  const branchId = vehicle.branchId;
  return (
    <section className={CARD}>
      <h2 className="mb-4 text-base font-semibold text-foreground">Details</h2>
      <VehicleDetailsFields value={details} onChange={setDetails} routes={routes} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Button disabled={pending} onClick={() => run(() => updateVehicle({ branchId, ...details, seats: Number(details.seats) }), "Details saved")}>
          Save details
        </Button>
        {confirming ? (
          <span className="flex gap-2">
            <Button variant="outline" onClick={() => setConfirming(false)}>Keep</Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => run(() => removeVehicle({ branchId }), `${vehicle.plate} removed`, () => router.push("/business/fleet"))}
            >
              Remove {vehicle.plate}
            </Button>
          </span>
        ) : (
          <Button variant="ghost" onClick={() => setConfirming(true)}>Remove vehicle</Button>
        )}
      </div>
    </section>
  );
}
