"use client";

import * as React from "react";
import { Check, ChevronUp, Plus, Search, X } from "lucide-react";

import { Cover } from "@/components/cover";
import { LikeButton } from "@/components/likes/like-button";
import { SearchFoot, SongLine, useSongSearch } from "@/components/social/song-picker";
import type { LiveRequest, LiveState } from "@/lib/live/types";
import type { Person, Song } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { useLive } from "./live-provider";

/** Up for the next song: one tap, and it counts for you. */
export function VoteButton({ q, className }: { q: LiveRequest; className?: string }) {
  const { vote } = useLive();
  return (
    <button type="button" aria-pressed={q.mine} aria-label={`${q.mine ? "Take back your vote for" : "Vote for"} ${q.track.title}, ${q.votes}`} onClick={() => vote(q.id, !q.mine)} className={cn("flex h-10 min-w-12 shrink-0 items-center justify-center gap-0.5 rounded-full px-2.5 text-sm font-bold tabular-nums transition active:scale-90", q.mine ? "bg-foreground text-background" : "bg-foreground/8 hover:bg-foreground/15", className)}>
      <ChevronUp className="size-4.5" strokeWidth={2.75} />{q.votes}
    </button>
  );
}

function AddLine({ song, live }: { song: Song; live: LiveState }) {
  const { request } = useLive();
  const lined = live.queue.find((q) => q.track.youtubeId === song.youtubeId);
  const on = live.playback.track?.youtubeId === song.youtubeId;
  return (
    <SongLine song={song}>
      {on ? <span className="shrink-0 text-xs font-semibold text-muted-foreground">On now</span>
        : lined?.mine ? <span className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-background"><Check className="size-4.5" aria-label="Lined up" /></span>
        : <button type="button" onClick={() => void request(song)} aria-label={`Request ${song.title}`} className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground/8 transition hover:bg-foreground/15 active:scale-90"><Plus className="size-5" /></button>}
    </SongLine>
  );
}

const Head = ({ children, note }: { children: React.ReactNode; note?: string }) => <h3 className="flex items-baseline gap-2 px-2 pt-5 pb-1 text-base font-bold">{children}{note && <span className="text-xs font-medium text-muted-foreground">{note}</span>}</h3>;

/** Search and request at the top; then what's coming, what would suit, and what just played. */
export function Songs({ live, people, autoFocus }: { live: LiveState; people: Map<string, Person>; autoFocus?: boolean }) {
  const { act } = useLive();
  const [query, setQuery] = React.useState("");
  const s = useSongSearch(query);
  const host = live.room.hostId === live.me;

  // New ideas with every song, because they follow what's on and who's here.
  const [ideas, setIdeas] = React.useState<Song[]>([]);
  const { slug } = live.room;
  const turn = live.playback.version;
  React.useEffect(() => {
    const stop = new AbortController();
    const t = setTimeout(() => void fetch(`/api/live/${slug}/ideas`, { signal: stop.signal }).then((r) => (r.ok ? r.json() : null)).then((d: { songs?: Song[] } | null) => { if (d?.songs?.length) setIdeas(d.songs); }, () => {}), 400);
    return () => { clearTimeout(t); stop.abort(); };
  }, [slug, turn]);

  const taken = new Set([live.playback.track?.youtubeId, ...live.queue.map((q) => q.track.youtubeId)]);
  const fitting = ideas.filter((t) => !taken.has(t.youtubeId)).slice(0, 8);
  const mine = s.mine.filter((t) => !taken.has(t.youtubeId)).slice(0, 5);
  const who = (id: string | null) => (id === live.me ? "you" : id ? people.get(id)?.name.split(" ")[0] : undefined);

  return (
    <div className="px-2 pt-3 pb-6 @4xl:px-5 @4xl:pt-5">
      <label className="relative mx-2 block">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
        <input id="ask" autoFocus={autoFocus} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Request any song" aria-label="Request any song" className="h-12 w-full rounded-full bg-foreground/8 pr-12 pl-12 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground" />
        {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear" className="absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-full hover:bg-foreground/8"><X className="size-4.5" /></button>}
      </label>

      {s.searching ? (
        <div className="pt-2">{s.songs.map((t) => <AddLine key={t.youtubeId} song={t} live={live} />)}<SearchFoot s={s} /></div>
      ) : (
        <>
          <Head note={live.queue.length > 1 ? "Most votes plays first" : undefined}>Up next</Head>
          {live.queue.length ? (
            <ol>
              {live.queue.map((q, i) => (
                <li key={q.id} className="group/q flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-foreground/5">
                  <span className="w-4 text-center text-sm font-semibold text-muted-foreground tabular-nums">{i + 1}</span>
                  <Cover title={q.track.title} src={q.track.thumbnailUrl} sizes="44px" className="size-11 shrink-0 rounded-md" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{q.track.title}</span><span className="block truncate text-xs text-muted-foreground">{[q.track.artist, who(q.by) && `asked for by ${who(q.by)}`].filter(Boolean).join(", ")}</span></span>
                  {(host || q.by === live.me) && <button type="button" onClick={() => void act({ do: "unqueue", id: q.id })} aria-label={`Remove ${q.track.title}`} className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/8 hover:text-foreground"><X className="size-4" /></button>}
                  <VoteButton q={q} />
                </li>
              ))}
            </ol>
          ) : <p className="px-2 py-2 text-sm text-muted-foreground">Nothing yet, so Tazama will pick. Ask for a song and it goes on next.</p>}

          {fitting.length > 0 && <><Head>Good for this room</Head><div className="grid grid-cols-1 @3xl:grid-cols-2">{fitting.map((t) => <AddLine key={t.youtubeId} song={t} live={live} />)}</div></>}
          {mine.length > 0 && <><Head>From what you play</Head><div className="grid grid-cols-1 @3xl:grid-cols-2">{mine.map((t) => <AddLine key={t.youtubeId} song={t} live={live} />)}</div></>}
          {live.playback.recent.length > 0 && (
            <><Head>Just played</Head><div className="grid grid-cols-1 @3xl:grid-cols-2">{live.playback.recent.slice(0, 8).map((t, i) => <SongLine key={t.youtubeId + i} song={t} note={who(t.by) && `picked by ${who(t.by)}`}><LikeButton size="md" track={{ videoId: t.youtubeId, title: t.title, artist: t.artist, thumbnailUrl: t.thumbnailUrl }} /></SongLine>)}</div></>
          )}
        </>
      )}
    </div>
  );
}
