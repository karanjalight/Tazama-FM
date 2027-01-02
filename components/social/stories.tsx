"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Send, X } from "lucide-react";
import { toast } from "sonner";

import { replyToStoryAction } from "@/app/dashboard/people/actions";
import { SongMenu } from "@/components/likes/song-menu";
import { Cover } from "@/components/cover";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import type { Story } from "@/lib/social/types";
import { cn, formatRelativeTime } from "@/lib/utils";
import { Avatar } from "./avatar";
import { SongButton, useSong } from "./buttons";
import { CharacterArt } from "./character-art";

const KEY = "tz.stories.seen";
const QUICK = ["🔥", "❤️", "😂", "🙌", "👀"];
const TICK = 100;
const LENGTH = 7000;

/** Which stories this browser has opened: person to the time of the newest song seen. */
const listeners = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY) ?? "{}"; } catch { return "{}"; } };
function markSeen(id: string, at: string) {
  try {
    const all = Object.entries({ ...(JSON.parse(read()) as Record<string, string>), [id]: at }).slice(-200);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(all)));
  } catch { /* private browsing: rings just stay lit */ }
  listeners.forEach((l) => l());
}
function useSeen(): Record<string, string> {
  const raw = React.useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, read, () => "{}");
  return React.useMemo(() => { try { return JSON.parse(raw) as Record<string, string>; } catch { return {}; } }, [raw]);
}

/** What people played today. Nobody posts these: listening makes them. */
export function Stories({ stories }: { stories: Story[] }) {
  const seen = useSeen();
  const [open, setOpen] = React.useState<number | null>(null);
  if (!stories.length) return null;
  return (
    <section aria-label="Played today">
      <ul className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
        {stories.map((s, i) => {
          const fresh = (seen[s.person.id] ?? "") < s.at;
          return (
            <li key={s.person.id}>
              <button type="button" onClick={() => setOpen(i)} className="group w-19 text-center">
                <span className={cn("mx-auto block size-16.5 rounded-full p-[3px]", s.live ? "bg-play" : fresh ? "bg-linear-45 from-amber-400 via-brand to-fuchsia-600" : "bg-foreground/20")}>
                  <span className="block size-full rounded-full border-3 border-background transition-transform group-active:scale-95"><Avatar person={s.person} dot={false} className="size-full" /></span>
                </span>
                <span className={cn("mt-1 block truncate px-1 text-xs", fresh ? "font-medium" : "text-muted-foreground")}>{s.you ? "You" : s.person.name.split(" ")[0]}</span>
                {s.live && <span className="sr-only">, listening now</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {open !== null && <Viewer stories={stories} start={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function Viewer({ stories, start, onClose }: { stories: Story[]; start: number; onClose: () => void }) {
  const router = useRouter();
  const [at, setAt] = React.useState({ who: start, song: 0 });
  const [spent, setSpent] = React.useState(0);
  const [held, setHeld] = React.useState(false);
  const [text, setText] = React.useState("");
  const [busy, begin] = React.useTransition();
  const story = stories[at.who];
  const song = story.songs[at.song];
  const { current, playing } = useSong(song);
  const first = story.person.name.split(" ")[0];

  const go = React.useCallback((by: 1 | -1) => {
    setSpent(0);
    const song = at.song + by;
    if (song >= 0 && song < story.songs.length) return setAt({ ...at, song });
    const who = at.who + by;
    if (who >= stories.length) return onClose();
    if (who >= 0) setAt({ who, song: by === 1 ? 0 : stories[who].songs.length - 1 });
  }, [at, story, stories, onClose]);

  React.useEffect(() => markSeen(story.person.id, story.at), [story]);

  // Time stands still while holding, typing, or playing the song.
  const paused = held || playing || text !== "" || busy;
  React.useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => (spent + TICK >= LENGTH ? go(1) : setSpent(spent + TICK)), TICK);
    return () => clearTimeout(t);
  }, [paused, spent, go]);

  function reply(body: string) {
    if (!body.trim() || busy) return;
    begin(async () => {
      const res = await replyToStoryAction(story.person.id, body, song).catch(() => null);
      if (!res?.ok) return void toast.error("That didn’t send. Please try again.");
      setText("");
      toast.success(`Sent to ${first}.`, { action: { label: "Open chat", onClick: () => router.push(`/dashboard/chats/${res.chatId}`) } });
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogPortal>
        <DialogOverlay className="bg-black/90" />
        <DialogPrimitive.Popup
          aria-label={`What ${first} played today`}
          onKeyDown={(e) => { if (e.target instanceof HTMLInputElement) return; if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}
          className="fixed inset-0 z-50 m-auto flex flex-col overflow-hidden bg-neutral-900 text-white outline-none sm:aspect-9/16 sm:h-[min(92svh,820px)] sm:rounded-2xl"
        >
          <div aria-hidden="true" className="absolute inset-0 scale-150 opacity-60 blur-3xl"><Cover key={song.youtubeId} title={song.title} src={song.thumbnailUrl} sizes="200px" className="size-full rounded-none" /></div>
          <div aria-hidden="true" className="absolute inset-0 bg-linear-to-b from-black/50 via-transparent to-black/80" />

          <div className="relative flex gap-1 px-3 pt-3">
            {story.songs.map((s, i) => <span key={s.youtubeId} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"><span className="block h-full rounded-full bg-white" style={{ width: `${i < at.song ? 100 : i === at.song ? (spent / LENGTH) * 100 : 0}%` }} /></span>)}
          </div>
          <div className="relative z-10 flex items-center gap-3 px-4 py-3">
            <Link href={`/dashboard/people/${story.person.handle}`} prefetch={false} className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar person={story.person} dot={false} className="size-10" />
              <span className="min-w-0"><span className="block truncate text-sm font-semibold">{story.you ? "You" : story.person.name}</span><span className="block truncate text-xs text-white/70">{story.person.character.title}</span></span>
            </Link>
            {/* Time stands still while the menu is open. */}
            <SongMenu song={song} tone="onDark" onOpen={setHeld} />
            <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 place-items-center rounded-full hover:bg-white/15"><X className="size-6" /></button>
          </div>

          <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-8" onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)} onPointerLeave={() => setHeld(false)}>
            <button type="button" aria-label="Back" onClick={() => go(-1)} className="absolute inset-y-0 left-0 w-1/3 touch-manipulation outline-none" />
            <button type="button" aria-label="Next" onClick={() => go(1)} className="absolute inset-y-0 right-0 w-2/3 touch-manipulation outline-none" />
            <div className="pointer-events-none relative w-[min(72%,38svh)]">
              <Cover title={song.title} src={song.thumbnailUrl} sizes="320px" className="shadow-2xl" />
              <CharacterArt look={story.person.character.look} backdrop={false} dancing={playing || story.live} className="absolute -right-[18%] -bottom-[14%] w-[58%] drop-shadow-xl" />
            </div>
            <div className="pointer-events-none mt-[14%] w-full text-center">
              <p className="line-clamp-2 text-2xl leading-tight font-bold">{song.title}</p>
              <p className="mt-1 truncate text-sm text-white/80">{song.artist}</p>
              <p className="mt-2 text-xs font-medium text-white/70" suppressHydrationWarning>{story.live && at.song === 0 ? "Listening now" : `Played ${formatRelativeTime(song.at)}`}{song.times > 1 && `, ${song.times} times today`}</p>
            </div>
            <SongButton song={song} queue={story.songs} className={cn("relative mt-5 size-15", current && "ring-4 ring-play/35")} />
          </div>

          {story.you ? (
            <p className="relative p-5 text-center text-sm text-white/75">This is what people see of your day. Turn it off in Settings, under Profile.</p>
          ) : (
            <div className="relative p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="mb-3 flex justify-center gap-2">
                {QUICK.map((e) => <button key={e} type="button" disabled={busy} onClick={() => reply(e)} aria-label={`Send ${e} to ${first}`} className="grid size-11 place-items-center rounded-full bg-white/12 text-2xl transition hover:bg-white/25 active:scale-125">{e}</button>)}
              </div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); reply(text); }}>
                <input value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} maxLength={500} placeholder={`Message ${first} about this song`} aria-label={`Message ${first}`} className="h-12 min-w-0 flex-1 rounded-full border border-white/40 bg-black/25 px-5 text-base outline-none placeholder:text-white/70 focus:border-white sm:text-sm" />
                {text && <button type="submit" disabled={busy} aria-label="Send" className="grid size-12 place-items-center rounded-full bg-white text-black">{busy ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}</button>}
              </form>
            </div>
          )}
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}
