"use client";

import * as React from "react";
import Link from "next/link";
import { AtSign, Flag, Link2, Loader2, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { inviteAction } from "@/app/dashboard/live/actions";
import { reportAction } from "@/app/dashboard/people/actions";
import { Avatar } from "@/components/social/avatar";
import { FollowButton, MessageButton } from "@/components/social/buttons";
import { CharacterArt } from "@/components/social/character-art";
import { Pane } from "@/components/social/pane";
import { PeoplePicker } from "@/components/social/people-picker";
import { MatchPill, why } from "@/components/social/person-card";
import { SOFT, SOLID } from "@/components/social/pills";
import type { LiveState } from "@/lib/live/types";
import type { Person } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { useLive } from "./live-provider";

/** Everyone here, closest taste to yours first. */
export function People({ live, people, onPerson, onInvite }: { live: LiveState; people: Map<string, Person>; onPerson: (id: string) => void; onInvite: () => void }) {
  const here = live.here.flatMap((id) => people.get(id) ?? []);
  const rank = (p: Person) => (p.you ? 1000 : 0) + (p.match?.percent ?? 0);
  return (
    <div className="h-full overflow-y-auto overscroll-contain p-3">
      <button type="button" onClick={onInvite} className={cn(SOFT, "mb-2 h-11 w-full")}><UserPlus className="size-4.5" />Invite people</button>
      <ul>
        {here.sort((a, b) => rank(b) - rank(a)).map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-foreground/5">
            <button type="button" disabled={p.you} onClick={() => onPerson(p.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <Avatar person={p} dot={false} className="size-12" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-sm font-semibold"><span className="truncate">{p.name}{p.you && " (you)"}</span>{p.id === live.room.hostId && <span className="shrink-0 rounded bg-foreground/12 px-1.5 py-px text-[10px]">Host</span>}</span>
                <span className="line-clamp-2 text-xs text-muted-foreground">{p.you ? p.character.title : [p.match && p.match.percent >= 20 && `${p.match.percent}% match`, why(p)].filter(Boolean).join(" · ")}</span>
              </span>
            </button>
            {!p.you && <FollowButton person={p} className="h-9 px-3.5" />}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Who's this? Enough to say hello, without leaving the room. */
export function PersonPane({ person, live, onClose, onMention }: { person: Person; live: LiveState; onClose: () => void; onMention: () => void }) {
  const { act } = useLive();
  const host = live.room.hostId === live.me;
  const first = person.name.split(" ")[0];
  const both = [...new Set([...(person.match?.artists ?? []), ...(person.match?.genres ?? [])])].slice(0, 6);
  return (
    <Pane title={person.name} onClose={onClose}>
      <div className="min-h-0 overflow-y-auto">
        <div className="flex items-center gap-4">
          <span className="relative shrink-0"><CharacterArt look={person.character.look} dancing className="size-28 rounded-2xl" /></span>
          <div className="min-w-0">
            <MatchPill person={person} className="inline-block" />
            <p className="mt-1.5 font-bold">{person.character.title}</p>
            <p className="mt-0.5 line-clamp-3 text-sm text-muted-foreground">{person.bio || person.character.line}</p>
          </div>
        </div>
        {both.length > 0 && <div className="mt-4"><p className="text-sm font-semibold">You both love</p><p className="mt-1.5 flex flex-wrap gap-1.5">{both.map((t) => <span key={t} className="rounded-full bg-foreground/8 px-3 py-1.5 text-sm">{t}</span>)}</p></div>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <FollowButton person={person} className="h-11" />
          <MessageButton personId={person.id} className="h-11" />
          <button type="button" onClick={onMention} className={cn(SOFT, "h-11")}><AtSign className="size-4" />Say hi here</button>
          <Link href={`/dashboard/people/${person.handle}`} prefetch={false} className={cn(SOFT, "h-11")}>See profile</Link>
        </div>
        <div className="mt-3 flex justify-center gap-1 text-sm text-muted-foreground">
          <button type="button" onClick={() => void reportAction("person", person.id).then((r) => (r.ok ? toast.success("Thanks, we’ve got your report.") : toast.error("That didn’t work. Please try again.")))} className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 hover:bg-foreground/8 hover:text-foreground"><Flag className="size-4" />Report</button>
          {host && <button type="button" onClick={async () => { onClose(); if (await act({ do: "kick", id: person.id })) toast(`${first} can’t come back into this room.`); }} className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 hover:bg-foreground/8 hover:text-foreground"><UserMinus className="size-4" />Remove from room</button>}
        </div>
      </div>
    </Pane>
  );
}

export async function shareLink(live: LiveState) {
  const url = `${location.origin}/rooms/${live.room.slug}`;
  const song = live.playback.track;
  const text = song ? `Come listen with us: “${song.title}” is on right now in ${live.room.name}.` : `Come listen with us in ${live.room.name}.`;
  if (navigator.share && matchMedia("(hover: none)").matches) return void navigator.share({ title: live.room.name, text, url }).catch(() => {});
  await navigator.clipboard.writeText(url).then(() => toast.success("Link copied."), () => toast(url));
}

export function InvitePane({ live, onClose }: { live: LiveState; onClose: () => void }) {
  const [picked, setPicked] = React.useState<Person[]>([]);
  const [busy, start] = React.useTransition();
  const open = live.room.access === "public";
  return (
    <Pane title="Invite people" onClose={onClose} className="h-[85svh] sm:h-[36rem]">
      {open ? <button type="button" onClick={() => void shareLink(live)} className={cn(SOFT, "mb-3 h-11 w-full")}><Link2 className="size-4.5" />Share a link</button>
        : <p className="mb-3 text-sm text-muted-foreground">This room is private. Only people you invite can come in.</p>}
      <PeoplePicker picked={picked} onChange={setPicked} />
      <button type="button" disabled={!picked.length || busy} className={cn(SOLID, "mt-3 h-12 w-full")} onClick={() => start(async () => {
        const res = await inviteAction(live.room.slug, picked.map((p) => p.id)).catch(() => null);
        if (!res?.ok) return void toast.error("That didn’t go through. Please try again.");
        toast.success(res.sent === 1 ? "Invite sent." : `${res.sent} invites sent.`);
        onClose();
      })}>{busy && <Loader2 className="size-4 animate-spin" />}{picked.length > 1 ? `Invite ${picked.length} people` : "Send invite"}</button>
    </Pane>
  );
}
