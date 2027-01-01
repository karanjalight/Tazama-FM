"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Check, Search } from "lucide-react";

import { GenrePhoto } from "@/components/browse/genre-tile";
import { FEATURED_GENRES, getGenre, searchGenres, type Genre } from "@/lib/genres";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";

/**
 * Pick the sounds you love, from photo tiles. The well-known genres show first;
 * searching reveals the whole catalogue, native genres included (benga,
 * gengetone, ohangla). At least one is enforced by the caller.
 */
export function GenreSelect({
  value,
  onChange,
  error,
  disabled,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  error?: string;
  disabled?: boolean;
}) {
  const reduce = usePrefersReducedMotion();
  const [query, setQuery] = React.useState("");

  function toggle(v: string) {
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  }

  const results = React.useMemo<Genre[]>(() => {
    if (query.trim()) return searchGenres(query, 60);
    // Chosen sounds that aren't among the usual ones stay in view.
    const extra = value.filter((v) => !FEATURED_GENRES.some((g) => g.value === v)).flatMap((v) => getGenre(v) ?? []);
    return [...extra, ...FEATURED_GENRES];
  }, [query, value]);

  return (
    <div className="space-y-3">
      {/* search */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search genres (afrobeats, benga, drill…)"
          disabled={disabled}
          className="h-10 w-full rounded-xl border border-input bg-background pr-3 pl-9 text-sm text-foreground outline-none transition-[box-shadow,border-color] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:opacity-50"
        />
      </div>

      {/* results: a photo for each sound, kept in place when chosen */}
      <div role="group" aria-label="Genre preferences" className="no-scrollbar grid max-h-80 grid-cols-2 gap-2 overflow-y-auto rounded-xl sm:grid-cols-3">
        {results.map((g) => {
          const on = value.includes(g.value);
          return (
            <motion.button
              key={g.value}
              type="button"
              role="checkbox"
              aria-checked={on}
              aria-label={g.label}
              disabled={disabled}
              onClick={() => toggle(g.value)}
              whileTap={reduce ? undefined : { scale: 0.96 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
              className={cn(
                "relative isolate aspect-16/10 overflow-hidden rounded-xl text-left text-white outline-none",
                "focus-visible:ring-3 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
                on && "ring-3 ring-brand ring-inset",
              )}
            >
              <GenrePhoto value={g.value} sizes="200px" />
              <span className="absolute inset-x-2.5 bottom-2 text-sm leading-tight font-bold">{g.label}</span>
              {on && <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-brand text-white"><Check className="size-4" strokeWidth={3} /></span>}
            </motion.button>
          );
        })}
        {results.length === 0 && <p className="col-span-full py-3 text-sm text-muted-foreground">No genres match “{query}”.</p>}
      </div>

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
