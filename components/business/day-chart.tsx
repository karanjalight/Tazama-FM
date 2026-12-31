"use client";

import * as React from "react";

import { formatCount, formatShortDate } from "@/components/business/advertisements/format";

const W = 600;
const H = 200;
const TOP = 14;

/** A smooth line that never rises or dips past the days it connects. */
function smoothPath(points: [number, number][]): string {
  return points.reduce((path, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = points[i - 1];
    const mid = (px + x) / 2;
    return `${path} C${mid},${py} ${mid},${y} ${x},${y}`;
  }, "");
}

/** One number per day. One series, so no legend; the header names the day being read. */
export function DayChart({ title, noun, days, total }: { title: string; noun: string; days: { date: string; value: number }[]; total: number }) {
  const id = React.useId();
  const [active, setActive] = React.useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.value));
  const shown = active === null ? null : days[active];
  const x = (i: number) => ((i + 0.5) / days.length) * W;
  const y = (v: number) => TOP + (1 - v / max) * (H - TOP);
  const line = smoothPath(days.map((d, i) => [x(i), y(d.value)]));

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <div className="p-5 pb-0" aria-live="polite">
        <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
        <p className="mt-1 text-4xl font-bold tracking-tight text-foreground tabular-nums">{formatCount(shown ? shown.value : total)}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{shown ? `${noun} on ${formatShortDate(shown.date)}` : `${noun} in the last ${days.length} days`}</p>
      </div>
      <div className="relative mt-4 h-40 grow" onPointerLeave={() => setActive(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full text-violet-500">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity=".38" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
            </linearGradient>
          </defs>
          <path d={`${line} L${x(days.length - 1)},${H} L${x(0)},${H} Z`} fill={`url(#${id})`} />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {active !== null && shown && (
          <>
            <span className="pointer-events-none absolute inset-y-0 w-px bg-foreground/20" style={{ left: `${(x(active) / W) * 100}%` }} />
            <span
              className="pointer-events-none absolute size-3 -translate-1/2 rounded-full bg-violet-500 ring-2 ring-card"
              style={{ left: `${(x(active) / W) * 100}%`, top: `${(y(shown.value) / H) * 100}%` }}
            />
          </>
        )}
        <div className="absolute inset-0 flex">
          {days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              aria-label={`${formatShortDate(d.date)}: ${formatCount(d.value)} ${noun}`}
              onPointerEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="h-full flex-1"
            />
          ))}
        </div>
      </div>
      <div className="flex justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
        <span>{formatShortDate(days[0].date)}</span>
        <span>{formatShortDate(days[days.length - 1].date)}</span>
      </div>
    </section>
  );
}
