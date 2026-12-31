"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { createVehicle } from "@/app/business/fleet/actions";
import { GenreChipPicker } from "@/components/business/genre-chip-picker";
import { VehicleDetailsFields, type VehicleDetails } from "@/components/business/transport/vehicle-details-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TransportRoute } from "@/lib/transport/types";

const MAX_HOUSE_GENRES = 5;

export function AddVehicleDialog({ routes, defaultOpen }: { routes: TransportRoute[]; defaultOpen: boolean }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(defaultOpen);
  const [plate, setPlate] = React.useState("");
  const [nickname, setNickname] = React.useState("");
  const [details, setDetails] = React.useState<VehicleDetails>({ vehicleType: "Minibus", seats: "33", routeId: null });
  const [genres, setGenres] = React.useState<string[]>([]);
  const [error, setError] = React.useState("");
  const [created, setCreated] = React.useState<{ slug: string; code: string | null } | null>(null);
  const [pending, startTransition] = React.useTransition();

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) return;
    if (defaultOpen) router.replace("/business/fleet");
    setPlate("");
    setNickname("");
    setError("");
    setCreated(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    startTransition(async () => {
      const result = await createVehicle({ ...details, seats: Number(details.seats), plate, nickname, genres });
      if (result.ok) setCreated(result);
      else setError(result.error);
    });
  }

  return (
    <>
      <Button variant="brand" size="lg" onClick={() => setOpen(true)}>Add vehicle</Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92svh] max-w-lg overflow-y-auto">
          {created ? (
            <>
              <DialogHeader>
                <DialogTitle>Vehicle added</DialogTitle>
                <DialogDescription>
                  {created.code
                    ? "On the vehicle's screen, open Tazama at /pair and type this code. It works for 7 days."
                    : "Its screen couldn't be set up. Open the vehicle to add one."}
                </DialogDescription>
              </DialogHeader>
              {created.code && <p className="py-4 text-center font-mono text-5xl font-semibold tracking-widest text-foreground">{created.code}</p>}
              <DialogFooter>
                <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>Done</Button>
                <Button size="lg" onClick={() => router.push(`/business/fleet/${created.slug}`)}>Open vehicle</Button>
              </DialogFooter>
            </>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <DialogHeader>
                <DialogTitle>Add a vehicle</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="plate">Number plate</Label>
                  <Input id="plate" value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="KDA 123A" required maxLength={20} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nickname">Name (optional)</Label>
                  <Input id="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="What passengers call it" maxLength={40} />
                </div>
              </div>
              <VehicleDetailsFields value={details} onChange={setDetails} routes={routes} />
              <div className="space-y-1.5">
                <Label>Music when nobody has chosen</Label>
                <p className="text-xs text-muted-foreground">Pick 1 to {MAX_HOUSE_GENRES}. Passengers take over as they join.</p>
                <GenreChipPicker value={genres} onChange={setGenres} max={MAX_HOUSE_GENRES} compact />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <DialogFooter>
                <Button type="submit" variant="brand" size="lg" disabled={pending || !plate.trim() || genres.length === 0}>
                  {pending ? "Adding…" : "Add vehicle"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
