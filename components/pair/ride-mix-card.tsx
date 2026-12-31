"use client";

import * as React from "react";
import { Users } from "lucide-react";
import { toast } from "sonner";

import { setRideGenres } from "@/app/pair/actions";
import { MAX_PASSENGER_GENRES } from "@/lib/transport/shared-playlist";
import { cn } from "@/lib/utils";
import type { RideMix } from "@/lib/transport/types";

const COLLAPSED_COUNT = 12;

/** A passenger's say in the vehicle's playlist: tap up to three genres. */
export function RideMixCard({
  deviceSlug,
  ride,
  genres,
  onSaved,
}: {
  deviceSlug: string;
  ride: RideMix;
  genres: { value: string; label: string }[];
  onSaved: () => void;
}) {
  const [picks, setPicks] = React.useState(ride.mine);
  const [expanded, setExpanded] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  function toggle(value: string) {
    const next = picks.includes(value) ? picks.filter((g) => g !== value) : [...picks, value];
    const previous = picks;
    setPicks(next);
    startTransition(async () => {
      const result = await setRideGenres(deviceSlug, next);
      if (!result.ok) {
        setPicks(previous);
        toast.error(result.error);
        return;
      }
      onSaved();
    });
  }

  const shown = expanded ? genres : genres.filter((g, i) => i < COLLAPSED_COUNT || picks.includes(g.value));

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h2 className="text-base font-semibold text-foreground">What do you want to hear?</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Pick up to {MAX_PASSENGER_GENRES}. Everyone on board gets an equal say.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {shown.map((g) => {
          const selected = picks.includes(g.value);
          return (
            <button
              key={g.value}
              type="button"
              aria-pressed={selected}
              disabled={pending || (!selected && picks.length >= MAX_PASSENGER_GENRES)}
              onClick={() => toggle(g.value)}
              className={cn(
                "min-h-10 rounded-full border px-4 text-sm font-medium transition-colors disabled:opacity-50",
                selected ? "border-foreground bg-foreground text-background" : "border-input text-foreground hover:bg-muted",
              )}
            >
              {g.label}
            </button>
          );
        })}
        {genres.length > COLLAPSED_COUNT && (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="min-h-10 px-2 text-sm font-medium text-muted-foreground underline-offset-4 hover:underline"
          >
            {expanded ? "Show fewer" : "More genres"}
          </button>
        )}
      </div>

      {ride.votes.length > 0 && (
        <p className="mt-4 flex items-start gap-2 border-t border-border pt-3 text-sm text-muted-foreground">
          <Users className="mt-0.5 size-4 shrink-0" />
          <span>On board: {ride.votes.map((v) => `${v.label} (${v.passengers})`).join(", ")}</span>
        </p>
      )}
    </section>
  );
}
