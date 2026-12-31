"use client";

import * as React from "react";
import { toast } from "sonner";

import { createRoute, deleteRoute } from "@/app/business/fleet/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TransportRoute } from "@/lib/transport/types";

export interface RouteRow extends TransportRoute {
  vehicles: number;
  passengers: number;
}

const FIELDS = [
  { key: "code", label: "Route number", placeholder: "46" },
  { key: "origin", label: "From", placeholder: "CBD" },
  { key: "destination", label: "To", placeholder: "Kawangware" },
] as const;
const EMPTY = { code: "", origin: "", destination: "" };

export function RoutesWorkspace({ routes, canEdit }: { routes: RouteRow[]; canEdit: boolean }) {
  const [form, setForm] = React.useState(EMPTY);
  const [error, setError] = React.useState("");
  const [confirming, setConfirming] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function add(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    startTransition(async () => {
      const result = await createRoute(form);
      if (result.ok) setForm(EMPTY);
      else setError(result.error);
    });
  }

  function remove(routeId: string) {
    startTransition(async () => {
      const result = await deleteRoute({ routeId });
      setConfirming(null);
      if (!result.ok) toast.error(result.error);
    });
  }

  return (
    <div className="space-y-6">
      {canEdit && (
        <form onSubmit={add} className="rounded-2xl border border-border bg-card p-5">
          <div className="grid items-end gap-4 sm:grid-cols-[8rem_1fr_1fr_auto]">
            {FIELDS.map((f) => (
              <div key={f.key} className="space-y-1.5">
                <Label htmlFor={`route-${f.key}`}>{f.label}</Label>
                <Input
                  id={`route-${f.key}`}
                  value={form[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  placeholder={f.placeholder}
                  required
                />
              </div>
            ))}
            <Button type="submit" variant="brand" className="h-11 px-5" disabled={pending}>Add route</Button>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
        </form>
      )}

      {routes.length === 0 ? (
        <p className="text-sm text-muted-foreground">No routes yet.</p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {routes.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
              <span className="min-w-12 font-mono text-lg font-semibold text-foreground">{r.code}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">{r.origin} – {r.destination}</p>
                <p className="text-sm text-muted-foreground">
                  {r.vehicles} {r.vehicles === 1 ? "vehicle" : "vehicles"}, {r.passengers.toLocaleString()} passengers in 30 days
                </p>
              </div>
              {canEdit &&
                (confirming === r.id ? (
                  <span className="flex items-center gap-2">
                    <Button variant="outline" onClick={() => setConfirming(null)}>Keep</Button>
                    <Button variant="destructive" disabled={pending} onClick={() => remove(r.id)}>Remove route {r.code}</Button>
                  </span>
                ) : (
                  <Button variant="ghost" onClick={() => setConfirming(r.id)}>Remove</Button>
                ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
