"use client";

import * as React from "react";

import type { RoomTrack } from "@/lib/rooms/types";

const DEBOUNCE_MS = 400;

/** Debounced song search. `results` is null until there is something to search for. */
export function useTrackSearch() {
  const [query, setQueryState] = React.useState("");
  const [results, setResults] = React.useState<RoomTrack[] | null>(null);
  const [searching, setSearching] = React.useState(false);
  const timerRef = React.useRef<number | null>(null);
  // Only the latest search may land: replies can arrive out of order.
  const latestRef = React.useRef(0);

  React.useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  function setQuery(value: string) {
    setQueryState(value);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const search = ++latestRef.current;

    const q = value.trim();
    if (q.length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    timerRef.current = window.setTimeout(async () => {
      let tracks: RoomTrack[] = [];
      try {
        const res = await fetch("/api/rooms/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q }),
        });
        tracks = ((await res.json()) as { tracks?: RoomTrack[] }).tracks ?? [];
      } catch {
        // Shown as no matches.
      }
      if (latestRef.current !== search) return;
      setResults(tracks);
      setSearching(false);
    }, DEBOUNCE_MS);
  }

  return { query, setQuery, results, searching };
}
