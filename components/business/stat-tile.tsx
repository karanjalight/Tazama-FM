import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type StatColor =
  | "violet"
  | "blue"
  | "emerald"
  | "amber"
  | "fuchsia"
  | "rose"
  | "pink";

export interface StatItem {
  key: string;
  label: string;
  value: string;
  sublabel?: string;
  delta?: string;
  deltaLabel?: string;
  icon: LucideIcon;
  color: StatColor;
}

// Static class map — Tailwind can't resolve interpolated `bg-${color}-500/15`.
const COLOR_CLASSES: Record<StatColor, string> = {
  violet: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
  blue: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  emerald: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  amber: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  fuchsia: "bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-400",
  rose: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
  pink: "bg-pink-500/15 text-pink-600 dark:text-pink-400",
};

export function StatTile({ stat, delayMs = 0 }: { stat: StatItem; delayMs?: number }) {
  const Icon = stat.icon;
  return (
    <div
      className="flex animate-in flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-4 duration-500 fill-mode-both fade-in slide-in-from-bottom-1 sm:p-5"
      style={{ animationDelay: `${delayMs}ms` }}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-sm font-medium text-muted-foreground">{stat.label}</p>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full sm:size-9", COLOR_CLASSES[stat.color])}>
          <Icon className="size-4.5" />
        </span>
      </div>
      <div>
        <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums sm:text-3xl">{stat.value}</p>
        {stat.delta ? (
          <p className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            ↑ {stat.delta}
            {stat.deltaLabel && <span className="text-muted-foreground"> {stat.deltaLabel}</span>}
          </p>
        ) : stat.sublabel ? (
          <p className="mt-1 text-xs text-muted-foreground">{stat.sublabel}</p>
        ) : null}
      </div>
    </div>
  );
}
