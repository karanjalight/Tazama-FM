"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import { ChevronLeft, CircleStop, DoorOpen, Ellipsis, Lock, Pause, Play, Share2, UserPlus, Users } from "lucide-react";

import { Avatar } from "@/components/social/avatar";
import { SOFT, SOLID } from "@/components/social/pills";
import type { LiveState } from "@/lib/live/types";
import type { Person } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { Chat } from "./chat";
import { useLive } from "./live-provider";
import { InvitePane, People, PersonPane, shareLink } from "./people";
import { Songs } from "./songs";
import { Stage } from "./stage";

const ITEM = "flex cursor-default items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm outline-none select-none data-highlighted:bg-muted";
type Tab = "chat" | "songs" | "people";

/** A live room. Opening it puts you in it: music, chat and all. */
export function LiveRoom({ first }: { first: LiveState }) {
  const { live: joined, enter, leave, act } = useLive();
  const router = useRouter();
  const [tab, setTab] = React.useState<Tab>("chat");
  const [draft, setDraft] = React.useState("");
  const [person, setPerson] = React.useState<string | null>(null);
  const [inviting, setInviting] = React.useState(false);

  // Once per room opened. Leaving must not put you straight back in.
  const entered = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (entered.current === first.room.slug) return;
    entered.current = first.room.slug;
    enter(first);
  }, [first, enter]);

  // While someone types on a phone, the crowd makes way for the chat. It comes back a
  // beat late, or it would push whatever they tapped next out from under their finger.
  const [typing, setTyping] = React.useState(false);
  const rest = React.useRef<number | undefined>(undefined);
  const onType = (e: React.FocusEvent) => {
    if ((e.target as HTMLElement).id !== "live-say") return;
    window.clearTimeout(rest.current);
    if (e.type === "focus") setTyping(true);
    else rest.current = window.setTimeout(() => setTyping(false), 400);
  };

  const live = joined?.room.slug === first.room.slug ? joined : first;
  const people = React.useMemo(() => new Map<string, Person>(live.people.map((p) => [p.id, p])), [live.people]);
  const host = live.room.hostId === live.me;
  const hostName = people.get(live.room.hostId)?.name;
  const canResume = host || !live.here.includes(live.room.hostId);

  const out = () => { leave(); router.push("/dashboard/live"); };

  if (live.status !== "in") return <Closed live={live} host={host} hostName={hostName} />;

  const tabs: [Tab, string][] = [["chat", "Chat"], ["songs", live.queue.length ? `Songs (${live.queue.length})` : "Songs"], ["people", `People (${live.here.length})`]];
  const mention = (p: Person) => { setPerson(null); setTab("chat"); setDraft((d) => `@${p.name.split(" ")[0]} ${d}`); setTimeout(() => document.getElementById("live-say")?.focus(), 50); };

  return (
    // Phones: less the header and the bottom nav. Wider: the panel, less its top bar.
    <div data-typing={typing || undefined} onFocus={onType} onBlur={onType} className="group/room @container h-[calc(100svh-7.5rem)] md:h-[calc(100svh-10rem)]">
      <div className="flex h-full flex-col @4xl:flex-row">
        <div className="flex min-w-0 flex-col @4xl:flex-1 @4xl:overflow-y-auto @4xl:overscroll-contain">
          <header className="flex items-center gap-2 bg-neutral-950 py-2 pr-2 pl-1.5 text-white @4xl:sticky @4xl:top-0 @4xl:z-20 @4xl:px-4 @4xl:py-3">
            <Link href="/dashboard/live" aria-label="All live rooms" className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-white/10"><ChevronLeft className="size-6" /></Link>
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-1.5 text-base leading-tight font-bold @4xl:text-xl"><span className="truncate">{live.room.name}</span>{live.room.access === "private" && <Lock className="size-3.5 shrink-0 text-white/70" aria-label="Private" />}</h1>
              <p className="flex items-center gap-1.5 truncate text-xs text-white/75"><span className="size-1.5 shrink-0 rounded-full bg-brand" />Live{hostName && <span className="truncate">{host ? "You’re hosting" : `Hosted by ${hostName}`}</span>}</p>
            </div>
            <button type="button" onClick={() => setTab("people")} aria-label={`${live.here.length} here now`} className="hidden h-10 items-center rounded-full pr-3 pl-1 hover:bg-white/10 @4xl:flex">
              <span className="flex">{live.here.flatMap((id) => people.get(id) ?? []).slice(0, 4).map((p) => <Avatar key={p.id} person={p} dot={false} className="-ml-2 size-8 rounded-full ring-2 ring-neutral-950 first:ml-0" />)}</span>
              <span className="ml-2 text-sm font-semibold tabular-nums">{live.here.length} here</span>
            </button>
            <button type="button" onClick={() => setInviting(true)} className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-3.5 text-sm font-bold text-black transition active:scale-95"><UserPlus className="size-4" />Invite</button>
            <Menu.Root>
              <Menu.Trigger aria-label="More" className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-white/10"><Ellipsis className="size-5" /></Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner align="end" sideOffset={6} className="z-50">
                  <Menu.Popup className="min-w-52 rounded-xl border border-border bg-popover p-1.5 shadow-lift outline-none">
                    {live.room.about && <p className="max-w-64 px-3 pt-1.5 pb-2.5 text-sm text-muted-foreground">{live.room.about}</p>}
                    {live.room.access === "public" && <Menu.Item className={ITEM} onClick={() => void shareLink(live)}><Share2 className="size-4" />Share link</Menu.Item>}
                    {host && live.playback.isPlaying && <Menu.Item className={ITEM} onClick={() => void act({ do: "pause" })}><Pause className="size-4" />Pause for everyone</Menu.Item>}
                    {canResume && !live.playback.isPlaying && !live.spent && <Menu.Item className={ITEM} onClick={() => void act({ do: "resume" })}><Play className="size-4" />Play for everyone</Menu.Item>}
                    <Menu.Item className={ITEM} onClick={out}><DoorOpen className="size-4" />Leave room</Menu.Item>
                    {host && <Menu.Item className={cn(ITEM, "text-brand")} onClick={async () => { if (await act({ do: "end" })) out(); }}><CircleStop className="size-4" />End room for everyone</Menu.Item>}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </header>
          <Stage live={live} people={people} onPerson={setPerson} />
          <div className="hidden @4xl:block"><Songs live={live} people={people} /></div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col border-border @4xl:w-96 @4xl:flex-none @4xl:border-l @6xl:w-104">
          <div role="tablist" aria-label="Room" className="flex shrink-0 border-b border-border px-2">
            {tabs.map(([t, label]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("relative h-11 flex-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground aria-selected:text-foreground aria-selected:after:absolute aria-selected:after:inset-x-6 aria-selected:after:bottom-0 aria-selected:after:h-0.5 aria-selected:after:rounded-full aria-selected:after:bg-foreground", t === "songs" && "@4xl:hidden")}>{label}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {/* Wide screens have the songs on the left, so this side goes on showing the chat. */}
            <div className={cn("h-full", tab === "people" && "hidden", tab === "songs" && "hidden @4xl:block")}><Chat live={live} people={people} draft={draft} setDraft={setDraft} onPerson={setPerson} onInvite={() => setInviting(true)} onSong={() => { setTab("songs"); setTimeout(() => [...document.querySelectorAll<HTMLInputElement>("#ask")].find((el) => el.offsetParent)?.focus(), 50); }} /></div>
            {tab === "songs" && <div className="h-full overflow-y-auto overscroll-contain @4xl:hidden"><Songs live={live} people={people} /></div>}
            {tab === "people" && <People live={live} people={people} onPerson={setPerson} onInvite={() => setInviting(true)} />}
          </div>
        </div>
      </div>
      {person && people.get(person) && <PersonPane person={people.get(person)!} live={live} onClose={() => setPerson(null)} onMention={() => mention(people.get(person)!)} />}
      {inviting && <InvitePane live={live} onClose={() => setInviting(false)} />}
    </div>
  );
}

function Closed({ live, host, hostName }: { live: LiveState; host: boolean; hostName?: string }) {
  const { act, leave } = useLive();
  const [title, line] = live.status === "full" ? ["This room is full", `${hostName ?? "The host"}’s room has all ${live.cap} places taken. We’ll let you in as soon as someone leaves.`]
    : live.status === "removed" ? ["You can’t come back into this room", "The host removed you. There’s plenty more going on."]
    : host ? ["You ended this room", "Open it again and everyone can come back in."] : ["This room has ended", `${hostName ?? "The host"} called it a night.`];
  return (
    <div className="grid h-[calc(100svh-7.5rem)] place-content-center justify-items-center px-6 text-center md:h-[calc(100svh-10rem)]">
      <span className="grid size-16 place-items-center rounded-full bg-foreground/8">{live.status === "full" ? <Users className="size-7" /> : <DoorOpen className="size-7" />}</span>
      <h1 className="mt-5 text-2xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-1.5 max-w-sm text-muted-foreground">{line}</p>
      <div className="mt-6 flex gap-2">
        {host && live.status === "ended" && <button type="button" onClick={() => void act({ do: "open" })} className={cn(SOLID, "h-11 px-5")}>Open it again</button>}
        <Link href="/dashboard/live" onClick={leave} className={cn(SOFT, "h-11 px-5")}>See other rooms</Link>
      </div>
    </div>
  );
}
