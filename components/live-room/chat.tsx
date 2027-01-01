"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, CircleAlert, Music, Music2, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { reportAction } from "@/app/dashboard/people/actions";
import { Cover } from "@/components/cover";
import { Avatar } from "@/components/social/avatar";
import { SOFT } from "@/components/social/pills";
import type { LiveMessage, LiveState } from "@/lib/live/types";
import { REACTION_EMOJIS } from "@/lib/rooms/channel";
import type { Person } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { useLive } from "./live-provider";
import { VoteButton } from "./songs";

const first = (p?: Person) => p?.name.split(" ")[0] ?? "Someone";
const LINES = ["This one! 🔥", "Who picked this?", "Turn it up 🔊", "Where’s everyone listening from?", "On my way home 🚌", "I need this playlist"];

/** Talk, with what happens to the music woven in. */
export function Chat({ live, people, draft, setDraft, onPerson, onSong, onInvite }: {
  live: LiveState; people: Map<string, Person>; draft: string; setDraft: React.Dispatch<React.SetStateAction<string>>;
  onPerson: (id: string) => void; onSong: () => void; onInvite: () => void;
}) {
  const { messages, say, react, online } = useLive();
  const list = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  const mention = (name: string) => { setDraft((d) => `@${name} ${d.replace(/^@\S+\s/, "")}`); document.getElementById("live-say")?.focus(); };
  const [away, setAway] = React.useState(false);
  const lastId = messages.at(-1)?.id;

  const toEnd = (smooth: boolean) => list.current?.scrollTo({ top: list.current.scrollHeight, behavior: smooth ? "smooth" : "instant" });
  // Follow along, unless they've scrolled up to read.
  const awayRef = React.useRef(false);
  React.useEffect(() => { if (!awayRef.current) toEnd(false); }, [lastId]);
  React.useEffect(() => {
    const el = list.current;
    if (!el) return;
    const watch = new ResizeObserver(() => { if (!awayRef.current) toEnd(false); });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  function send(text: string) {
    if (!text.trim()) return;
    awayRef.current = false;
    setAway(false);
    say(text);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1">
        <div
          ref={list}
          role="log"
          aria-label="Room chat"
          onScroll={(e) => { const el = e.currentTarget; const up = el.scrollHeight - el.scrollTop - el.clientHeight > 120; awayRef.current = up; setAway(up); }}
          className="flex h-full flex-col overflow-y-auto overscroll-contain px-3 pt-3 pb-2"
        >
          <span className="flex-1" />
          {messages.map((m, i) => <Line key={m.id} m={m} before={messages[i - 1]} live={live} people={people} open={open === m.id} onOpen={() => setOpen(open === m.id ? null : m.id)} onReply={() => { setOpen(null); mention(first(m.by ? people.get(m.by) : undefined)); }} onPerson={onPerson} />)}
          {live.here.length < 2 && (
            <div className="my-2 flex items-center gap-3 rounded-2xl bg-foreground/6 p-3.5">
              <p className="min-w-0 flex-1 text-sm"><b className="block font-semibold">It’s just you in here</b><span className="text-muted-foreground">Music’s better with company.</span></p>
              <button type="button" onClick={onInvite} className={SOFT}><UserPlus className="size-4" />Invite</button>
            </div>
          )}
        </div>
        {away && <button type="button" onClick={() => toEnd(true)} className="absolute bottom-2 left-1/2 flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-foreground px-4 text-sm font-semibold text-background shadow-lift"><ArrowDown className="size-4" />Latest</button>}
      </div>

      <div className="border-t border-border pb-2.5">
        {!online && <p role="status" className="px-4 pt-2 text-xs font-medium text-muted-foreground">No connection. Anything you send goes out when you’re back.</p>}
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto px-2.5 pt-2">
          {REACTION_EMOJIS.map((e) => <button key={e} type="button" aria-label={`React ${e}`} onClick={() => react(e)} className="grid size-10 shrink-0 place-items-center rounded-full text-[22px] transition hover:bg-foreground/8 active:scale-75">{e}</button>)}
          <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" />
          {LINES.map((t) => <button key={t} type="button" onClick={() => send(t)} className="h-9 shrink-0 rounded-full bg-foreground/8 px-3.5 text-sm font-medium whitespace-nowrap transition hover:bg-foreground/15 active:scale-95">{t}</button>)}
        </div>
        <form className="flex items-center gap-2 px-2.5 pt-2" onSubmit={(e) => { e.preventDefault(); send(draft); setDraft(""); }}>
          <button type="button" onClick={onSong} aria-label="Request a song" className="grid size-11 shrink-0 place-items-center rounded-full bg-foreground/8 transition hover:bg-foreground/15 active:scale-95"><Music className="size-5" /></button>
          <input id="live-say" value={draft} maxLength={500} onChange={(e) => setDraft(e.target.value)} autoComplete="off" enterKeyHint="send" placeholder="Say something" aria-label="Say something" className="h-11 min-w-0 flex-1 rounded-full bg-foreground/8 px-4.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground @4xl:text-[15px]" />
          <button type="submit" disabled={!draft.trim()} aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-strong text-white transition active:scale-90 disabled:bg-foreground/8 disabled:text-muted-foreground"><ArrowUp className="size-5" strokeWidth={2.5} /></button>
        </form>
      </div>
    </div>
  );
}

const MINI = "h-8 rounded-full bg-foreground/8 px-3 text-xs font-semibold transition hover:bg-foreground/15";

function Line({ m, before, live, people, open, onOpen, onReply, onPerson }: { m: LiveMessage; before?: LiveMessage; live: LiveState; people: Map<string, Person>; open: boolean; onOpen: () => void; onReply: () => void; onPerson: (id: string) => void }) {
  const { say, resend, act } = useLive();
  const by = m.by ? people.get(m.by) : undefined;
  const mine = m.by === live.me;
  const host = live.room.hostId === live.me;

  if (m.kind === "playing" && m.track) {
    return <p className="my-1.5 flex items-center gap-2 px-1 text-xs text-muted-foreground"><Music2 className="size-3.5 shrink-0" /><span className="min-w-0 truncate"><b className="font-semibold text-foreground">{m.track.title}</b>{m.track.artist && ` by ${m.track.artist}`}</span></p>;
  }
  if (!by) return null; // someone who left Tazama, or whom you've blocked

  if (m.kind === "join") {
    return (
      <p className="my-1 flex items-center gap-2 px-1 text-xs text-muted-foreground">
        <button type="button" onClick={() => !mine && onPerson(by.id)} className="font-semibold text-foreground hover:underline">{mine ? "You" : first(by)}</button> came in
        {!mine && live.here.includes(by.id) && <button type="button" onClick={() => say(`👋 Karibu @${first(by)}!`)} className="rounded-full bg-foreground/8 px-2.5 py-1 font-semibold text-foreground transition hover:bg-foreground/15 active:scale-95">👋 Say hi</button>}
      </p>
    );
  }

  const run = before?.by === m.by && before?.kind === "text" && m.kind === "text" && m.at - before.at < 3 * 60_000;
  const asked = m.kind === "request" ? live.queue.find((q) => q.id === m.queueId) : undefined;
  const me = people.get(live.me);
  const forMe = !mine && !!me && m.kind === "text" && m.body.toLowerCase().includes(`@${first(me).toLowerCase()}`);
  return (
    <div className={cn("flex gap-2.5 rounded-xl px-1 py-0.5", !run && "mt-2", forMe && "bg-brand/12 py-1.5")}>
      <span className="w-9 shrink-0">{!run && <button type="button" onClick={() => !mine && onPerson(by.id)} aria-label={by.name} className="block"><Avatar person={by} dot={false} className="size-9" /></button>}</span>
      <div className={cn("min-w-0 flex-1", m.status === "sending" && "opacity-60")}>
        {!run && <p className="truncate text-[13px] leading-5 font-bold">{mine ? "You" : by.name}{by.id === live.room.hostId && <span className="ml-1.5 rounded bg-foreground/12 px-1.5 py-px text-[10px] font-semibold">Host</span>}</p>}
        {m.kind === "request" && m.track ? (
          <div className="mt-1 flex items-center gap-3 rounded-xl bg-foreground/6 p-2">
            <Cover title={m.track.title} src={m.track.thumbnailUrl} sizes="48px" className="size-12 shrink-0 rounded-md" />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{m.track.title}</span><span className="block truncate text-xs text-muted-foreground">{m.track.artist}</span></span>
            {asked ? <VoteButton q={asked} /> : <span className="shrink-0 pr-2 text-xs font-medium text-muted-foreground">{live.playback.track?.youtubeId === m.track.youtubeId ? "On now" : "Played"}</span>}
          </div>
        ) : (
          <button type="button" aria-expanded={open} disabled={!!m.status} onClick={onOpen} className="block max-w-full text-left text-[15px] leading-snug break-words whitespace-pre-wrap select-text">{m.body}</button>
        )}
        {open && (
          <div ref={(el) => el?.scrollIntoView({ block: "nearest" })} className="mt-1 mb-1 flex gap-1.5">
            {!mine && <button type="button" onClick={onReply} className={MINI}>Reply</button>}
            {(mine || host) && <button type="button" onClick={() => { onOpen(); void act({ do: "unsay", id: m.id }); }} className={MINI}>Delete</button>}
            {!mine && <button type="button" onClick={() => { onOpen(); void reportAction("live", m.id).then((r) => (r.ok ? toast.success("Thanks, we’ve got your report.") : toast.error("That didn’t work. Please try again."))); }} className={MINI}>Report</button>}
          </div>
        )}
        {m.status === "failed" && <button type="button" onClick={() => resend(m.id)} className="mt-0.5 flex items-center gap-1 text-xs font-medium text-brand"><CircleAlert className="size-3.5" />Not sent yet. Tap to try again</button>}
      </div>
    </div>
  );
}
