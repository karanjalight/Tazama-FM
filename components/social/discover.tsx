"use client";

import * as React from "react";
import { Search } from "lucide-react";

import type { Person } from "@/lib/social/types";
import { PersonCard } from "./person-card";

export function Discover({ people }: { people: Person[] }) {
  const [query, setQuery] = React.useState("");
  const [found, setFound] = React.useState<{ q: string; people: Person[] } | null>(null);
  const q = query.trim();

  React.useEffect(() => {
    if (q.length < 2) return;
    const stop = new AbortController();
    const t = setTimeout(() => void fetch(`/api/social/people?q=${encodeURIComponent(q)}`, { signal: stop.signal }).then((r) => r.json()).then((d: { people?: Person[] }) => setFound({ q, people: d.people ?? [] }), () => {}), 200);
    return () => { clearTimeout(t); stop.abort(); };
  }, [q]);

  const searching = q.length >= 2;
  const shown = searching ? (found?.people ?? []) : people;
  return (
    <div className="space-y-6">
      <label className="relative block max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find people by name or @handle" aria-label="Find people" className="h-12 w-full rounded-full bg-card pr-4 pl-12 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground" />
      </label>
      {!searching && shown.length > 0 && <div><h2 className="text-2xl font-bold tracking-tight">Your kind of people</h2><p className="text-sm text-muted-foreground">Matched on what you both play, closest first.</p></div>}
      <div className="grid grid-cols-2 gap-3 @lg:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5">{shown.map((p) => <PersonCard key={p.id} person={p} />)}</div>
      {!shown.length && (!searching || found?.q === q) && <p className="py-16 text-center text-muted-foreground">{searching ? `No one called “${q}” yet.` : "You’ve met everyone so far. New people join all the time."}</p>}
    </div>
  );
}
