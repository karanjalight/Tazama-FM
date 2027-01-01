"use client";

import * as React from "react";
import { Check, Loader2, Search } from "lucide-react";

import type { Person } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";

/** Choose people: the ones you follow, or anyone by name or @handle. */
export function PeoplePicker({ picked, onChange }: { picked: Person[]; onChange: (people: Person[]) => void }) {
  const [query, setQuery] = React.useState("");
  const [shown, setShown] = React.useState<{ q: string; people: Person[] } | null>(null);
  const q = query.trim().length >= 2 ? query.trim() : "";

  React.useEffect(() => {
    const stop = new AbortController();
    const get = async (url: string) => ((await (await fetch(url, { signal: stop.signal })).json()) as { people?: Person[] }).people ?? [];
    const t = setTimeout(async () => {
      try {
        let people = await get(q ? `/api/social/people?q=${encodeURIComponent(q)}` : "/api/social/people?list=following");
        if (!q && !people.length) people = await get("/api/social/people");
        setShown({ q, people });
      } catch { if (!stop.signal.aborted) setShown({ q, people: [] }); }
    }, q ? 200 : 0);
    return () => { clearTimeout(t); stop.abort(); };
  }, [q]);

  const has = (p: Person) => picked.some((x) => x.id === p.id);
  const list = [...(q ? [] : picked), ...(shown?.people ?? []).filter((p) => q || !has(p))];
  return (
    <>
      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or @handle" aria-label="Search people" className="h-11 w-full rounded-full bg-foreground/8 pr-4 pl-11 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground sm:text-sm" />
      </label>
      <div className="-mx-2 mt-3 min-h-56 flex-1 overflow-y-auto overscroll-contain">
        {list.map((p) => (
          <button key={p.id} type="button" aria-pressed={has(p)} onClick={() => onChange(has(p) ? picked.filter((x) => x.id !== p.id) : [...picked, p])} className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-foreground/6">
            <Avatar person={p} className="size-11" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{p.name}</span>
              <span className="block truncate text-xs text-muted-foreground">@{p.handle}</span>
            </span>
            <span className={cn("grid size-6 place-items-center rounded-full border-2", has(p) ? "border-brand bg-brand text-white" : "border-foreground/25")}>{has(p) && <Check className="size-3.5" strokeWidth={3} />}</span>
          </button>
        ))}
        {shown?.q !== q && !list.length && <Loader2 className="mx-auto mt-10 size-5 animate-spin text-muted-foreground" />}
        {shown?.q === q && !list.length && <p className="px-4 py-10 text-center text-sm text-muted-foreground">{q ? `No one found for “${q}”.` : "Follow some people to see them here."}</p>}
      </div>
    </>
  );
}
