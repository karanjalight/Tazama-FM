"use client";

import * as React from "react";
import { Search, X } from "lucide-react";

import { ArtistCard } from "@/components/artists/artist-card";
import { Chips } from "@/components/listen/chips";
import type { ArtistCardData } from "@/lib/music/artists";

interface Page { artists: ArtistCardData[]; more: boolean }

async function load(params: Record<string, string>, signal?: AbortSignal): Promise<Page> {
  const res = await fetch(`/api/artists?${new URLSearchParams(params)}`, { signal });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/** Find an artist by name. What's typed replaces the page below until cleared. */
export function ArtistFinder({ children }: { children: React.ReactNode }) {
  const [q, setQ] = React.useState("");
  const [found, setFound] = React.useState<{ q: string; artists: ArtistCardData[] } | null>(null);
  const [deep, setDeep] = React.useState(false);
  const query = q.trim();
  const active = query.length >= 2;

  React.useEffect(() => {
    if (!active) return;
    const stop = new AbortController();
    const soon = window.setTimeout(async () => {
      try {
        const own = await load({ q: query }, stop.signal);
        setFound({ q: query, artists: own.artists });
        if (own.artists.length >= 3) return;
        // Few or no matches here: look further, then ask again.
        setDeep(true);
        await new Promise((r) => window.setTimeout(r, 700));
        if (stop.signal.aborted) return;
        const res = await fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: query, deep: true, keep: true }), signal: stop.signal });
        const more = (await res.json()) as { artists?: ArtistCardData[] };
        setFound({ q: query, artists: more.artists ?? own.artists });
      } catch {
        // Aborted, or offline: keep what's showing.
      } finally {
        if (!stop.signal.aborted) setDeep(false);
      }
    }, 180);
    return () => { window.clearTimeout(soon); stop.abort(); };
  }, [query, active]);

  return (
    <div className="space-y-8">
      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setDeep(false); }}
          placeholder="Find an artist"
          aria-label="Find an artist"
          className="h-12 w-full rounded-full bg-muted pr-12 pl-12 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {q && <button type="button" aria-label="Clear" onClick={() => setQ("")} className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:text-foreground"><X className="size-4.5" /></button>}
      </div>
      {active ? (
        <section aria-label="Artists found" aria-busy={deep || found?.q !== query}>
          {found && found.artists.length > 0 && <Grid artists={found.artists} />}
          {(deep || found?.q !== query) && !found?.artists.length && <GridSkeleton />}
          {deep && <p role="status" className="mt-4 text-sm text-muted-foreground">Looking further afield…</p>}
          {!deep && found?.q === query && found.artists.length === 0 && <p className="text-muted-foreground">We couldn’t find “{query}”. Check the spelling, or try one of their songs in Search.</p>}
        </section>
      ) : children}
    </div>
  );
}

/** Every artist, one genre or all, more as you go. */
export function ArtistExplorer({ genres, first, seed }: { genres: { value: string; label: string }[]; first: Page; seed: string }) {
  const [genre, setGenre] = React.useState("");
  const [page, setPage] = React.useState(0);
  const [data, setData] = React.useState(first);
  const [busy, setBusy] = React.useState(false);
  const latest = React.useRef(0);

  async function show(g: string, p: number) {
    const mine = ++latest.current;
    setGenre(g);
    setBusy(true);
    try {
      const next = await load({ seed, page: String(p), ...(g ? { genre: g } : {}) });
      if (latest.current !== mine) return;
      setPage(p);
      // The catalogue can grow between pages and shift who comes next.
      setData((d) => (p === 0 ? next : { artists: [...d.artists, ...next.artists.filter((a) => !d.artists.some((b) => b.slug === a.slug))], more: next.more }));
    } catch {
      // Leave the list as it is; the button stays to try again.
    }
    if (latest.current === mine) setBusy(false);
  }

  return (
    <section aria-label="Explore every artist" className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">Explore every artist</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Pick a sound, or keep scrolling</p>
      </div>
      <Chips label="Sound" value={genre} onChange={(g) => show(g, 0)} options={[{ value: "", label: "All" }, ...genres]} />
      <div className={busy ? "opacity-60 transition-opacity" : undefined}><Grid artists={data.artists} /></div>
      {data.more && (
        <button type="button" disabled={busy} onClick={() => show(genre, page + 1)} className="mx-auto block h-11 rounded-full bg-foreground/8 px-6 text-sm font-bold text-foreground transition-colors hover:bg-foreground/15">
          {busy ? "Loading…" : "Show more artists"}
        </button>
      )}
    </section>
  );
}

const GRID = "-mx-2 grid grid-cols-3 gap-y-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";
function Grid({ artists }: { artists: ArtistCardData[] }) {
  return <div className={GRID}>{artists.map((a) => <ArtistCard key={a.slug} artist={a} fill />)}</div>;
}
function GridSkeleton() {
  return <div className={GRID}>{Array.from({ length: 6 }, (_, i) => <div key={i} className="p-3"><div className="aspect-square animate-pulse rounded-full bg-muted" /><div className="mx-auto mt-3 h-3.5 w-2/3 animate-pulse rounded bg-muted" /></div>)}</div>;
}
