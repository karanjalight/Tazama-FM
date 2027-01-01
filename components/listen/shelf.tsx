"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** A titled row that swipes, with arrows on wider screens. */
export function Shelf({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode }) {
  const row = React.useRef<HTMLDivElement>(null);
  const go = (way: 1 | -1) => row.current?.scrollBy({ left: way * row.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section aria-label={title} className="space-y-2">
      <header className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="line-clamp-2 text-2xl font-bold tracking-tight text-balance text-foreground">{title}</h2>
          {subtitle && <p className="mt-0.5 truncate text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {action}
          <Arrow label={`Back in ${title}`} onClick={() => go(-1)}><ChevronLeft className="size-5" /></Arrow>
          <Arrow label={`More in ${title}`} onClick={() => go(1)}><ChevronRight className="size-5" /></Arrow>
        </div>
      </header>
      <div ref={row} className="no-scrollbar -mx-4 flex overflow-x-auto px-2 sm:-mx-6 sm:px-3 lg:-mx-8 lg:px-5">{children}</div>
    </section>
  );
}

function Arrow({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="hidden size-9 place-items-center rounded-full bg-foreground/8 text-foreground transition-colors hover:bg-foreground/15 md:grid">
      {children}
    </button>
  );
}
