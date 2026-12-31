"use client";

import * as React from "react";

import { formatCount, formatShortDate } from "@/components/business/advertisements/format";
import { cn } from "@/lib/utils";

/** One number per day. One series, so no legend; the header names the bar being read. */
export function DayBars({ title, noun, days, total }: { title: string; noun: string; days: { date: string; value: number }[]; total: number }) {
  const [active, setActive] = React.useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.value));
  const shown = active === null ? null : days[active];

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground" aria-live="polite">
        <span className="font-mono font-semibold text-foreground">{formatCount(shown ? shown.value : total)}</span>{" "}
        {shown ? `${noun} on ${formatShortDate(shown.date)}` : `${noun} in the last ${days.length} days`}
      </p>
      <div className="mt-5 flex h-40 items-end gap-0.5 border-b border-border" onPointerLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <button
            key={d.date}
            type="button"
            aria-label={`${formatShortDate(d.date)}: ${formatCount(d.value)} ${noun}`}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className="flex h-full flex-1 items-end justify-center"
          >
            <span
              className={cn("block w-full max-w-6 rounded-t bg-violet-500 transition-opacity", active !== null && active !== i && "opacity-40")}
              style={{ height: d.value ? `${Math.max(2, (d.value / max) * 100)}%` : 0 }}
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
