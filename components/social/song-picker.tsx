"use client";

import * as React from "react";
import { Loader2, Search } from "lucide-react";

import { SongMenu } from "@/components/likes/song-menu";
import { Cover } from "@/components/cover";
import { readSong } from "@/lib/social/song";
import type { Song } from "@/lib/social/types";
import { Pane } from "./pane";

/** One song in a list. With `menu`, its three dots are at the end. */
export function SongLine({ song, note, children, onPick, menu }: { song: Song; note?: string; children?: React.ReactNode; onPick?: () => void; menu?: boolean }) {
  const inside = (
    <>
      <Cover title={song.title} src={song.thumbnailUrl} sizes="44px" className="size-11 shrink-0 rounded-md" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{song.title}</span>
        <span className="block truncate text-xs text-muted-foreground">{[song.artist, note].filter(Boolean).join(", ")}</span>
      </span>
      {children}
    </>
  );
  const box = "flex w-full items-center gap-3 rounded-lg p-2 text-left";
  const line = onPick ? <button type="button" onClick={onPick} className={`${box} transition-colors hover:bg-foreground/6`}>{inside}</button> : <div className={box}>{inside}</div>;
  if (!menu) return line;
  return <div className="flex items-center pr-1"><div className="min-w-0 flex-1">{line}</div><SongMenu song={song} /></div>;
}

/** Songs for what's typed: yours first, then everything on Tazama, then YouTube if asked. */
export function useSongSearch(query: string) {
  const [mine, setMine] = React.useState<Song[] | null>(null);
  const [found, setFound] = React.useState<{ q: string; songs: Song[]; complete: boolean } | null>(null);
  const [looking, setLooking] = React.useState(false);
  const q = query.trim();

  React.useEffect(() => {
    void fetch("/api/social/mine").then((r) => r.json()).then((d: { songs?: Song[] }) => setMine(d.songs ?? []), () => setMine([]));
  }, []);

  const search = React.useCallback(async (text: string, far: boolean, signal?: AbortSignal) => {
    const res = await fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: text, deep: far }), signal }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { tracks?: unknown[]; complete?: boolean } | null;
    if (!signal?.aborted) setFound({ q: text, songs: (data?.tracks ?? []).flatMap((t) => readSong(t) ?? []), complete: data?.complete !== false });
  }, []);

  React.useEffect(() => {
    if (q.length < 2) return;
    const stop = new AbortController();
    const t = setTimeout(() => void search(q, false, stop.signal), 200);
    return () => { clearTimeout(t); stop.abort(); };
  }, [q, search]);

  const searching = q.length >= 2;
  const waiting = searching ? found?.q !== q : mine === null;
  return {
    q, searching, waiting, looking, mine: mine ?? [],
    songs: searching ? (found?.songs ?? []) : (mine ?? []),
    /** YouTube hasn't been asked yet. */
    canLookFurther: searching && !waiting && !!found && !found.complete,
    lookFurther: async () => { setLooking(true); await search(q, true); setLooking(false); },
  };
}

/** What to show under a song search while it runs, when it finds nothing, or to search wider. */
export function SearchFoot({ s }: { s: ReturnType<typeof useSongSearch> }) {
  return (
    <>
      {s.waiting && !s.songs.length && <Loader2 className="mx-auto mt-10 size-5 animate-spin text-muted-foreground" />}
      {!s.waiting && !s.songs.length && <p className="px-4 py-10 text-center text-sm text-muted-foreground">{s.searching ? `Nothing on Tazama for “${s.q}” yet.` : "Search for any song to get started."}</p>}
      {s.canLookFurther && (
        <button type="button" disabled={s.looking} onClick={() => void s.lookFurther()} className="mx-auto my-3 flex h-9 items-center gap-2 rounded-full bg-foreground/8 px-4 text-sm font-semibold hover:bg-foreground/15 disabled:opacity-60">
          {s.looking && <Loader2 className="size-4 animate-spin" />}Look on YouTube too
        </button>
      )}
    </>
  );
}

/** Choose one song. */
export function SongPicker({ title = "Pick a song", onPick, onClose }: { title?: string; onPick: (song: Song) => void; onClose: () => void }) {
  const [query, setQuery] = React.useState("");
  const s = useSongSearch(query);

  return (
    <Pane title={title} onClose={onClose}>
      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search songs or artists" aria-label="Search songs or artists" className="h-11 w-full rounded-full bg-foreground/8 pr-4 pl-11 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground sm:text-sm" />
      </label>
      <div className="-mx-2 mt-3 min-h-72 flex-1 overflow-y-auto overscroll-contain">
        {!s.searching && s.songs.length > 0 && <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">You played or liked</p>}
        {s.songs.map((song) => <SongLine key={song.youtubeId} song={song} onPick={() => onPick(song)} />)}
        <SearchFoot s={s} />
      </div>
    </Pane>
  );
}
