"use client";

import * as React from "react";
import Link from "next/link";
import { Clock, Search, X } from "lucide-react";

import { ArtistCard } from "@/components/artists/artist-card";
import { PlayButton } from "@/components/artists/play-button";
import { TrackRow } from "@/components/artists/track-row";
import { GenreTile } from "@/components/browse/genre-tile";
import { Cover } from "@/components/cover";
import { TrackCard } from "@/components/dashboard/track-card";
import { Chips } from "@/components/listen/chips";
import { Shelf } from "@/components/listen/shelf";
import { RoomSummaryCard } from "@/components/rooms/room-summary-card";
import type { ArtistCardData } from "@/lib/music/artists";
import type { RoomSummary } from "@/lib/rooms/types";
import type { Track } from "@/lib/tracks";

interface Results {
  tracks: Track[];
  artists: ArtistCardData[];
  rooms: RoomSummary[];
  genres: { value: string; label: string }[];
  related: Track[];
  complete: boolean;
  error?: string;
}
interface Genre { value: string; label: string; songs: number }
type View = "all" | "songs" | "artists" | "rooms";

const RECENT = "tazama:searches";
/** Our own songs, as you type. */
const QUICK_MS = 140;
/** YouTube, once you've stopped: each new search there costs quota. */
const DEEP_MS = 800;
const ROWS = 20;

function readRecent(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function SearchExperience({ initialQuery = "", mine, genres, hot }: { initialQuery?: string; mine: Genre[]; genres: Genre[]; hot: Track[] }) {
  const [text, setText] = React.useState(initialQuery);
  const [answer, setAnswer] = React.useState<{ q: string; results: Results } | null>(null);
  const [deep, setDeep] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [view, setView] = React.useState<View>("all");
  const [rows, setRows] = React.useState(ROWS);
  const [recent, setRecent] = React.useState<string[]>([]);
  const query = text.trim();
  const active = query.length >= 2;

  // Read after the first paint: the server doesn't know what this device searched.
  React.useEffect(() => {
    const t = window.setTimeout(() => setRecent(readRecent()), 0);
    return () => window.clearTimeout(t);
  }, []);

  const remember = React.useCallback((q: string) => {
    setRecent((old) => {
      const next = [q, ...old.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8);
      try { localStorage.setItem(RECENT, JSON.stringify(next)); } catch { /* private window */ }
      return next;
    });
  }, []);

  React.useEffect(() => {
    if (!active) return;
    const stop = new AbortController();
    const ask = async (more: boolean): Promise<Results> => {
      const res = await fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: query, deep: more }), signal: stop.signal });
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    };
    const started = Date.now();
    const timer = window.setTimeout(async () => {
      try {
        const quick = await ask(false);
        setFailed(false);
        setRows(ROWS);
        setAnswer({ q: query, results: quick });
        window.history.replaceState(null, "", `/dashboard/search?q=${encodeURIComponent(query)}`);
        if (!quick.complete) {
          setDeep(true);
          await new Promise((r) => window.setTimeout(r, Math.max(0, DEEP_MS - (Date.now() - started))));
          if (stop.signal.aborted) return;
          const full = await ask(true);
          // Keep what's on screen where it is and add to the end.
          const seen = new Set(quick.tracks.map((t) => t.youtubeId));
          const steady = quick.tracks.length >= 6;
          setAnswer({ q: query, results: { ...full, tracks: steady ? [...quick.tracks, ...full.tracks.filter((t) => !seen.has(t.youtubeId))] : full.tracks, related: quick.related.length ? quick.related : full.related } });
        }
        remember(query);
      } catch {
        if (!stop.signal.aborted) setFailed(true);
      } finally {
        if (!stop.signal.aborted) setDeep(false);
      }
    }, QUICK_MS);
    return () => { stop.abort(); window.clearTimeout(timer); };
  }, [query, active, remember]);

  function change(value: string) {
    setText(value);
    setDeep(false);
    setFailed(false);
    if (value.trim().length < 2) window.history.replaceState(null, "", "/dashboard/search");
  }

  const r = answer?.results;
  const current = answer?.q === query;
  const nothing = current && !deep && r && !r.tracks.length && !r.artists.length && !r.rooms.length && !r.genres.length;
  const views = ([["all", "All"], ["songs", "Songs"], ["artists", "Artists"], ["rooms", "Rooms"]] as const).filter(([v]) => v === "all" || (v === "songs" ? r?.tracks.length : v === "artists" ? r?.artists.length : r?.rooms.length));
  const on = views.some(([v]) => v === view) ? view : "all";

  return (
    <div className="space-y-8">
      <div className="relative max-w-2xl">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={text}
          onChange={(e) => change(e.target.value)}
          autoFocus
          placeholder="What do you want to play?"
          aria-label="Search songs, artists or rooms"
          className="h-13 w-full rounded-full bg-muted pr-12 pl-12 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {text && (
          <button type="button" onClick={() => change("")} aria-label="Clear search" className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground">
            <X className="size-5" />
          </button>
        )}
      </div>

      {!active && <Start mine={mine} genres={genres} hot={hot} recent={recent} onPick={change} onClear={() => { setRecent([]); try { localStorage.removeItem(RECENT); } catch { /* private window */ } }} />}

      {active && failed && <p role="alert" className="text-muted-foreground">Search isn’t answering. Check your connection and try again.</p>}
      {active && !r && !failed && <RowsSkeleton />}

      {active && r && (
        <div className="space-y-10" aria-busy={!current || deep}>
          {views.length > 2 && <Chips label="Show" value={on} onChange={(v) => setView(v as View)} options={views.map(([value, label]) => ({ value, label }))} />}

          {on === "all" && r.genres.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{r.genres.slice(0, 4).map((g) => <GenreTile key={g.value} {...g} className="aspect-16/9" />)}</div>
          )}

          {(on === "all" || on === "songs") && r.tracks.length > 0 && (
            <div className={on === "all" ? "grid gap-x-8 gap-y-8 xl:grid-cols-[20rem_minmax(0,1fr)]" : undefined}>
              {on === "all" && <TopResult results={r} />}
              <section aria-label="Songs" className="min-w-0 space-y-2">
                <h2 className="text-2xl font-bold tracking-tight text-foreground">Songs</h2>
                <div className="-mx-2">{r.tracks.slice(0, on === "all" ? Math.min(rows, 60) : 60).map((t, i) => <TrackRow key={t.youtubeId} track={t} index={i} queue={r.tracks} />)}</div>
                {on === "all" && r.tracks.length > rows && (
                  <button type="button" onClick={() => setRows(60)} className="text-sm font-bold text-muted-foreground hover:text-foreground hover:underline">Show all {r.tracks.length} songs</button>
                )}
                {deep && <p role="status" className="pt-2 text-sm text-muted-foreground">Finding more songs…</p>}
                {r.error && current && <p className="pt-2 text-sm text-muted-foreground">{r.error}</p>}
              </section>
            </div>
          )}
          {deep && r.tracks.length === 0 && <RowsSkeleton />}

          {on === "all" && r.artists.length > 0 && <Shelf title="Artists">{r.artists.map((a) => <ArtistCard key={a.slug} artist={a} />)}</Shelf>}
          {on === "artists" && <div className="-mx-2 grid grid-cols-3 gap-y-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">{r.artists.map((a) => <ArtistCard key={a.slug} artist={a} fill />)}</div>}

          {(on === "all" || on === "rooms") && r.rooms.length > 0 && (
            <section aria-label="Rooms" className="space-y-3.5">
              <h2 className="text-2xl font-bold tracking-tight text-foreground">Rooms</h2>
              <div className="flex flex-wrap gap-4">{r.rooms.map((room) => <RoomSummaryCard key={room.id} room={room} />)}</div>
            </section>
          )}

          {on === "all" && r.related.length >= 5 && (
            <Shelf title="More like this" subtitle="Keep going from here">{r.related.map((t) => <TrackCard key={t.id} track={t} queue={r.related} />)}</Shelf>
          )}
          {nothing && <p className="text-muted-foreground">Nothing matches “{query}”. Check the spelling, or try the artist’s name.</p>}
        </div>
      )}
    </div>
  );
}

function TopResult({ results }: { results: Results }) {
  const [artist] = results.artists;
  const [song] = results.tracks;
  // An artist leads only when the top song is theirs, so "Calm Down" stays a song.
  const lead = artist && song?.artist?.toLowerCase().includes(artist.name.toLowerCase()) ? artist : null;
  const mine = lead ? results.tracks.filter((t) => t.artist?.toLowerCase().includes(lead.name.toLowerCase())) : [song];
  const name = lead ? lead.name : song.title;
  return (
    <section aria-label="Top result" className="space-y-2">
      <h2 className="text-2xl font-bold tracking-tight text-foreground">Top result</h2>
      <div className="group relative rounded-xl bg-card p-5 transition-colors hover:bg-foreground/8">
        <Cover title={name} src={(lead ? lead.image : song.thumbnailUrl) ?? undefined} sizes="112px" className={lead ? "size-28 rounded-full shadow-lift" : "size-28 rounded-lg shadow-lift"} />
        <p className="mt-5 line-clamp-2 pr-16 text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl">
          {lead ? <Link href={`/dashboard/artists/${lead.slug}`} className="after:absolute after:inset-0">{name}</Link> : name}
        </p>
        <p className="mt-1.5 text-sm text-muted-foreground">{lead ? `Artist${lead.genre ? `, ${lead.genre}` : ""}` : `Song by ${song.artist ?? "an unknown artist"}`}</p>
        <PlayButton tracks={mine} size="md" label={name} className="absolute right-4 bottom-4 z-10" />
      </div>
    </section>
  );
}

function Start({ mine, genres, hot, recent, onPick, onClear }: { mine: Genre[]; genres: Genre[]; hot: Track[]; recent: string[]; onPick: (q: string) => void; onClear: () => void }) {
  const note = (g: Genre) => (g.songs >= 8 ? `${g.songs} songs` : undefined);
  const grid = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-5";
  return (
    <div className="space-y-10">
      {recent.length > 0 && (
        <section aria-label="Recent searches" className="flex flex-wrap items-center gap-2">
          {recent.map((q) => (
            <button key={q} type="button" onClick={() => onPick(q)} className="inline-flex h-9 max-w-56 items-center gap-2 rounded-full bg-foreground/8 px-4 text-sm font-semibold text-foreground transition-colors hover:bg-foreground/15">
              <Clock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="truncate">{q}</span>
            </button>
          ))}
          <button type="button" onClick={onClear} className="px-2 text-sm font-semibold text-muted-foreground hover:text-foreground">Clear</button>
        </section>
      )}
      {mine.length > 0 && (
        <section aria-label="Your sounds" className="space-y-4">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Your sounds</h2>
          <div className={grid}>{mine.map((g) => <GenreTile key={g.value} value={g.value} label={g.label} note={note(g)} />)}</div>
        </section>
      )}
      {hot.length >= 5 && <Shelf title="People are playing">{hot.map((t) => <TrackCard key={t.id} track={t} queue={hot} />)}</Shelf>}
      <section aria-label="Browse all" className="space-y-4">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">Browse all</h2>
        <div className={grid}>{genres.map((g) => <GenreTile key={g.value} value={g.value} label={g.label} note={note(g)} />)}</div>
        <p className="text-xs text-muted-foreground"><Link href="/photo-credits" className="underline underline-offset-2 hover:no-underline">Photo credits</Link></p>
      </section>
    </div>
  );
}

function RowsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-3">
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-3"><div className="size-10 rounded bg-muted" /><div className="flex-1 space-y-2"><div className="h-3.5 w-2/5 rounded bg-muted" /><div className="h-3 w-1/4 rounded bg-muted" /></div></div>
      ))}
    </div>
  );
}
