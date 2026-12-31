"use client";

import * as React from "react";

import { formatCount, formatShortDate } from "@/components/business/advertisements/format";
import type { PassengerDay } from "@/lib/transport/types";
import { cn } from "@/lib/utils";

/** Passengers per day. One series, so no legend; the header names the bar being read. */
export function PassengerDaysChart({ days, total }: { days: PassengerDay[]; total: number }) {
  const [active, setActive] = React.useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.passengers));
  const shown = active === null ? null : days[active];

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">Passengers connected</h2>
      <p className="mt-0.5 text-sm text-muted-foreground" aria-live="polite">
        <span className="font-mono font-semibold text-foreground">{formatCount(shown ? shown.passengers : total)}</span>{" "}
        {shown ? `on ${formatShortDate(shown.date)}` : `in the last ${days.length} days`}
      </p>
      <div className="mt-5 flex h-40 items-end gap-0.5 border-b border-border" onPointerLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <button
            key={d.date}
            type="button"
            aria-label={`${formatShortDate(d.date)}: ${d.passengers} passengers`}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className="flex h-full flex-1 items-end justify-center"
          >
            <span
              className={cn("block w-full max-w-6 rounded-t bg-violet-500 transition-opacity", active !== null && active !== i && "opacity-40")}
              style={{ height: d.passengers ? `${Math.max(2, (d.passengers / max) * 100)}%` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{formatShortDate(days[0].date)}</span>
        <span>{formatShortDate(days[days.length - 1].date)}</span>
      </div>
    </section>
  );
}
