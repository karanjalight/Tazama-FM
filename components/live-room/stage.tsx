"use client";

import * as React from "react";
import Image from "next/image";
import { AudioLines, Headphones, Loader2, Play, SkipForward, User } from "lucide-react";

import { Cover } from "@/components/cover";
import { LikeButton } from "@/components/likes/like-button";
import { SongMenu } from "@/components/likes/song-menu";
import { PlayPauseIcon } from "@/components/player/controls";
import { formatTime } from "@/components/player/format";
import { usePlayer } from "@/components/player/player-provider";
import { CharacterArt } from "@/components/social/character-art";
import type { LiveState } from "@/lib/live/types";
import type { Person } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { useLive } from "./live-provider";

const firstName = (p?: Person) => p?.name.split(" ")[0];
/** More than half, which is what the server asks for. */
export const skipsNeeded = (here: number) => Math.floor(here / 2) + 1;

/** What's on, who's here, and whether you're listening along. */
export function Stage({ live, people, onPerson }: { live: LiveState; people: Map<string, Person>; onPerson: (id: string) => void }) {
  const { synced, held, blocked, listen, goSolo, act } = useLive();
  const { isBuffering, isPlaying, currentTrack, togglePlay } = usePlayer();
  const { playback: p, room, me, here } = live;
  const song = p.track;
  const host = room.hostId === me;
  const hostHere = here.includes(room.hostId);
  const playing = p.isPlaying && !live.spent;
  const quiet = synced && playing && (held || blocked);
  const waiting = !song || (synced && playing && !quiet && !isPlaying && isBuffering);
  const need = skipsNeeded(here.length);
  const pickedBy = p.by === me ? "Your pick" : p.by && people.get(p.by) ? `${firstName(people.get(p.by))}’s pick` : "Picked by Tazama";

  return (
    <section aria-label="Now playing" className="relative isolate shrink-0 overflow-hidden bg-neutral-950 text-white">
      {song && <Image key={song.youtubeId} src={song.thumbnailUrl} alt="" fill sizes="60vw" className="-z-10 scale-125 object-cover opacity-55 blur-2xl" />}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-b from-black/35 via-black/45 to-black/80" />

      <div className="flex gap-3.5 px-4 pt-4 max-md:[@media(max-height:740px)]:pt-3 @4xl:gap-6 @4xl:px-7 @4xl:pt-7">
        {song ? <Cover title={song.title} src={song.thumbnailUrl} sizes="(min-width: 1024px) 208px, 88px" className="size-22 shrink-0 rounded-lg shadow-2xl max-md:[@media(max-height:740px)]:size-15 @4xl:size-44 @4xl:rounded-xl @6xl:size-52" /> : <span className="grid size-22 shrink-0 place-items-center rounded-lg bg-white/10 @4xl:size-44"><Loader2 className="size-6 animate-spin text-white/60" /></span>}
        <div className="flex min-w-0 flex-1 flex-col @4xl:justify-end">
          <p className="flex items-center gap-1.5 text-xs font-medium text-white/75 @4xl:text-sm">{song ? pickedBy : "Finding something good"}{waiting && song && <Loader2 className="size-3.5 animate-spin" />}</p>
          <h2 className="mt-0.5 line-clamp-2 text-lg max-md:[@media(max-height:740px)]:line-clamp-1 max-md:[@media(max-height:740px)]:text-base leading-tight font-bold text-balance @4xl:mt-2 @4xl:text-4xl @4xl:leading-[1.1] @4xl:font-extrabold @4xl:tracking-tight">{song?.title ?? "One moment"}</h2>
          <p className="mt-0.5 truncate text-sm text-white/75 @4xl:mt-2 @4xl:text-lg">{song?.artist}</p>
        </div>
        {song && <span className="-mr-2.5 flex shrink-0 items-start self-start"><LikeButton tone="onDark" size="md" track={{ videoId: song.youtubeId, title: song.title, artist: song.artist, thumbnailUrl: song.thumbnailUrl }} className="-mt-1 shrink-0" /><SongMenu song={song} tone="onDark" className="-mt-1" /></span>}
      </div>

      <div className="px-4 pt-3 max-md:[@media(max-height:740px)]:pt-2 @4xl:px-7 @4xl:pt-5">
        <Progress live={live} />
        <div className="mt-2.5 flex items-center gap-2">
          {!playing && song ? (
            live.spent ? <p className="text-sm font-medium text-white/85">{host ? "Your 2 free hours in this room are used up. Upgrade to keep the music on." : "The music has run out of free time. You can still chat."}</p>
              : host || !hostHere ? <button type="button" onClick={() => void act({ do: "resume" })} className={BIG}><Play className="size-4 fill-current" />Play for everyone</button>
              : <p className="text-sm font-medium text-white/85">Paused by the host</p>
          ) : quiet ? (
            <button type="button" onClick={listen} className={cn(BIG, "animate-[tz-rise_250ms_ease-out]")}><Headphones className="size-4" />{held ? "Catch up with the room" : "Tap to listen"}</button>
          ) : (
            <div role="radiogroup" aria-label="How you’re listening" className="flex rounded-full bg-black/45 p-1 text-sm font-semibold backdrop-blur-sm">
              <button type="button" role="radio" aria-checked={synced} onClick={() => !synced && listen()} className={SIDE}><AudioLines className="size-4" />In sync</button>
              <button type="button" role="radio" aria-checked={!synced} onClick={() => synced && goSolo()} className={SIDE}><User className="size-4" />On my own</button>
            </div>
          )}
          <span className="flex-1" />
          {song && playing && (
            <button type="button" disabled={!host && p.skips.includes(me)} onClick={() => void act({ do: "skip", version: p.version })} aria-label={host ? "Skip this song for everyone" : `Vote to skip, ${p.skips.length} of ${need}`} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-black/45 px-3.5 text-sm font-semibold backdrop-blur-sm transition hover:bg-black/65 active:scale-95 disabled:text-white/60">
              <SkipForward className="size-4 fill-current" />{host ? "Skip" : p.skips.length ? <span className="tabular-nums">{p.skips.length} of {need}</span> : "Skip?"}
            </button>
          )}
        </div>
      </div>

      {/* Phones have no player bar on this page, so your own music is controlled from here. */}
      {!synced && currentTrack && (
        <div className="mx-4 mt-2.5 flex items-center gap-2.5 rounded-lg bg-black/45 p-1.5 md:hidden">
          <Cover title={currentTrack.title} src={currentTrack.thumbnailUrl ?? undefined} sizes="36px" className="size-9 shrink-0 rounded" />
          <p className="min-w-0 flex-1 text-xs"><span className="block text-white/70">You’re playing</span><span className="block truncate font-semibold">{currentTrack.title}</span></p>
          <button type="button" onClick={togglePlay} aria-label={isPlaying ? "Pause" : "Play"} className="grid size-9 place-items-center"><PlayPauseIcon playing={isPlaying} className="size-5" /></button>
        </div>
      )}

      <Crowd live={live} people={people} dancing={playing} onPerson={onPerson} />
    </section>
  );
}
const BIG = "inline-flex h-10 items-center gap-2 rounded-full bg-white px-4.5 text-sm font-bold text-black transition active:scale-95";
const SIDE = "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-white/75 transition hover:text-white aria-checked:bg-white aria-checked:text-black";

function Progress({ live }: { live: LiveState }) {
  const { position } = useLive();
  const { isRoom, durationMs } = usePlayer();
  const [ms, setMs] = React.useState<number | null>(null);
  React.useEffect(() => {
    const t = setInterval(() => setMs(position()), 500);
    return () => clearInterval(t);
  }, [position]);
  const length = live.playback.durationMs ?? (isRoom ? durationMs : 0);
  const at = Math.min(ms ?? 0, length || Infinity);
  return (
    <div className="flex items-center gap-2.5 text-[11px] text-white/70 tabular-nums">
      <span>{formatTime(at)}</span>
      <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"><span className="block h-full origin-left rounded-full bg-white transition-transform duration-500 ease-linear" style={{ transform: `scaleX(${length ? at / length : 0})` }} /></span>
      <span>{length ? formatTime(length) : "–:––"}</span>
    </div>
  );
}

const SPEECH_FOR = 6_000;

/** Everyone in the room, moving to the same song. What they say and throw shows up over their heads. */
function Crowd({ live, people, dancing, onPerson }: { live: LiveState; people: Map<string, Person>; dancing: boolean; onPerson: (id: string) => void }) {
  const { floats, messages, react } = useLive();
  const [since, setSince] = React.useState<{ id: string; gone: boolean } | null>(null);
  const last = messages.findLast((m) => m.kind === "text" && m.by);
  const lastId = last?.id;
  // Only speech that arrives while you're looking; not what was said before you came in.
  const first = React.useRef<string | undefined>(lastId);
  React.useEffect(() => {
    if (!lastId || lastId === first.current) return;
    first.current = lastId;
    const show = setTimeout(() => setSince({ id: lastId, gone: false }), 0);
    const hide = setTimeout(() => setSince({ id: lastId, gone: true }), SPEECH_FOR);
    return () => { clearTimeout(show); clearTimeout(hide); };
  }, [lastId]);
  const speech = since && !since.gone && last?.id === since.id ? last : null;

  const order = [...live.here].sort((a, b) => Number(b === live.me) - Number(a === live.me) || Number(b === live.room.hostId) - Number(a === live.room.hostId));
  const shown = order.flatMap((id) => people.get(id) ?? []);
  return (
    <div className="no-scrollbar mt-1 overflow-x-auto overflow-y-hidden pt-9 max-md:group-data-typing/room:hidden max-md:[@media(max-height:740px)]:mt-0 max-md:[@media(max-height:740px)]:pt-6 @4xl:mt-3" role="group" aria-label={`In the room: ${shown.length}`}>
      <ul className="flex min-w-max justify-center px-4 @4xl:px-7">
        {shown.map((p) => (
          <li key={p.id} className="relative -ml-2 first:ml-0">
            <button type="button" onClick={() => (p.you ? react("🕺") : onPerson(p.id))} aria-label={p.you ? "You. Dance" : p.name} className="block transition-transform hover:-translate-y-1 active:scale-95">
              <CharacterArt look={p.character.look} dancing={dancing} backdrop={false} className="size-17 max-md:[@media(max-height:740px)]:size-12 @4xl:size-24" />
              <span className="absolute inset-x-1 bottom-1 truncate rounded-full bg-black/60 px-1.5 text-center text-[10px] leading-4 font-semibold @4xl:text-[11px]">{p.you ? "You" : firstName(p)}</span>
            </button>
            {speech?.by === p.id && <span aria-hidden="true" className="animate-in fade-in zoom-in-90 pointer-events-none absolute bottom-[82%] left-1/2 z-10 w-max max-w-36 -translate-x-1/2 truncate rounded-full bg-white px-3 py-1 text-xs font-semibold text-black shadow-lg">{speech.body}</span>}
            {floats.filter((f) => f.by === p.id).map((f) => <span key={f.id} aria-hidden="true" className="animate-float-up pointer-events-none absolute bottom-[70%] text-2xl @4xl:text-3xl" style={{ left: `${20 + (f.id % 5) * 13}%` }}>{f.emoji}</span>)}
          </li>
        ))}
      </ul>
    </div>
  );
}
