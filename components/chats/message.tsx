"use client";

import * as React from "react";
import Link from "next/link";
import { CircleAlert, CornerUpLeft, Headphones, SmilePlus, Trash2 } from "lucide-react";

import { SongMenu } from "@/components/likes/song-menu";
import { Cover } from "@/components/cover";
import { Avatar } from "@/components/social/avatar";
import { SongButton } from "@/components/social/buttons";
import { CharacterArt } from "@/components/social/character-art";
import { SongLine } from "@/components/social/song-picker";
import { VoiceMessage } from "@/components/voice/voice-message";
import type { ChatMessage } from "@/lib/chats/types";
import type { Face, Song } from "@/lib/social/types";
import { quick } from "@/lib/quick";
import { cn } from "@/lib/utils";

export const EMOJIS = ["❤️", "🔥", "😂", "😮", "😢", "🙌"];
const JUST_EMOJI = /^(?:\p{Extended_Pictographic}[\u{fe0f}\u{1f3fb}-\u{1f3ff}\u{200d}]*\s*){1,4}$/u;

export function Message({ m, mine, viewerId, by, showName, last, playVoice, songs, quoted, open, onOpen, onReply, onReact, onUnsend, onRetry }: {
  m: ChatMessage; mine: boolean; viewerId: string; by?: Face; showName: boolean;
  /** The last in a run by the same person, which gets the face and the tail. */
  last: boolean;
  playVoice: boolean; songs: Song[]; quoted: (id: string) => string; open: boolean;
  onOpen: (open: boolean) => void; onReply: () => void; onReact: (emoji: string | null) => void; onUnsend: () => void; onRetry: () => void;
}) {
  const given = m.reactions.find((r) => r.people.includes(viewerId))?.emoji ?? null;
  const loud = m.kind === "text" && !m.replyTo && !m.story && !!m.body && JUST_EMOJI.test(m.body.trim());
  const bubble = cn("rounded-3xl", mine ? "bg-brand-strong text-white" : "bg-muted text-foreground", last && (mine ? "rounded-br-md" : "rounded-bl-md"));
  const canAct = !m.deleted && !m.status;

  return (
    <div id={`m-${m.id}`} className={cn("group/m flex items-end gap-2", mine ? "justify-end" : "justify-start", m.reactions.length > 0 && "mb-3")}>
      {!mine && <span className="w-8 shrink-0">{last && by && <Avatar person={by} link dot={false} className="size-8" />}</span>}
      <div className={cn("relative flex max-w-[78%] min-w-0 flex-col sm:max-w-md", mine ? "items-end" : "items-start")}>
        {showName && <p className="mb-0.5 ml-3 text-xs font-semibold text-muted-foreground">{by?.name ?? "Someone who left"}</p>}
        {open && canAct && (
          <div role="toolbar" aria-label="Message" className={cn("z-10 mb-1 flex items-center gap-0.5 rounded-full border border-border bg-popover p-1 shadow-lift", mine ? "self-end" : "self-start")}>
            {EMOJIS.map((e) => <button key={e} type="button" aria-label={`React ${e}`} aria-pressed={given === e} onClick={() => { onReact(given === e ? null : e); onOpen(false); }} className={cn("grid size-9 place-items-center rounded-full text-xl transition hover:scale-120", given === e && "bg-foreground/12")}>{e}</button>)}
            <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-border" />
            <button type="button" aria-label="Reply" onClick={() => { onReply(); onOpen(false); }} className="grid size-9 place-items-center rounded-full hover:bg-foreground/8"><CornerUpLeft className="size-4.5" /></button>
            {mine && <button type="button" aria-label="Unsend" onClick={() => { onUnsend(); onOpen(false); }} className="grid size-9 place-items-center rounded-full text-brand hover:bg-foreground/8"><Trash2 className="size-4.5" /></button>}
          </div>
        )}
        <div
          className={cn("max-w-full touch-manipulation", m.status === "sending" && "opacity-60")}
          onDoubleClick={() => canAct && onReact(given === "❤️" ? null : "❤️")}
          onClick={(e) => { if (canAct && !(e.target as HTMLElement).closest("a,button") && matchMedia("(hover: none)").matches) onOpen(!open); }}
        >
          {m.replyTo && <button type="button" onClick={() => document.getElementById(`m-${m.replyTo!.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" })} className={cn("mb-1 block max-w-full rounded-2xl border-l-3 border-foreground/40 bg-foreground/6 px-3 py-1.5 text-left text-xs text-muted-foreground", mine && "ml-auto")}><b className="block font-semibold text-foreground">{quoted(m.replyTo.senderId)}</b><span className="line-clamp-2">{m.replyTo.text}</span></button>}
          {m.story && <div className={cn("mb-1 w-64 max-w-full rounded-2xl bg-foreground/6 p-1", mine && "ml-auto")}><p className="px-2 pt-1 text-xs text-muted-foreground">{mine ? "You replied to a song they played" : "Replied to a song you played"}</p><SongLine menu song={m.story}><SongButton song={m.story} className="size-9 shadow-none" /></SongLine></div>}
          {m.deleted ? <p className="rounded-3xl border border-border px-4 py-2 text-sm text-muted-foreground italic">Message unsent</p>
            : m.kind === "track" && m.track ? <TrackBubble m={m} song={m.track} mine={mine} queue={songs} />
            : m.kind === "voice" ? <div className="w-64 max-w-full"><VoiceMessage message={m} isOwn={mine} autoPlay={playVoice} /></div>
            : m.kind === "room" && m.room ? <Link href={`/dashboard/live/${m.room.slug}`} className="block w-64 max-w-full rounded-3xl bg-linear-135 from-brand-strong to-fuchsia-800 p-4 text-white transition hover:brightness-110"><Headphones className="size-7" /><span className="mt-2 block text-lg leading-tight font-bold">{m.room.name}</span><span className="mt-0.5 block text-sm text-white/80">Same song, same moment, together.</span><span className="mt-3 grid h-9 place-items-center rounded-full bg-white text-sm font-bold text-black">Join</span></Link>
            : m.kind === "post" ? <PostBubble m={m} bubble={bubble} />
            : loud ? <p className="text-5xl leading-tight">{m.body}</p>
            : <p className={cn(bubble, "px-4 py-2 text-[15px] leading-snug break-words whitespace-pre-wrap")}>{m.body}</p>}
        </div>
        {m.reactions.length > 0 && (
          <div className={cn("absolute -bottom-3.5 flex gap-1", mine ? "right-2" : "left-2")}>
            {m.reactions.map((r) => <button key={r.emoji} type="button" aria-label={`${r.emoji}, ${r.people.length}`} aria-pressed={r.emoji === given} onClick={() => onReact(r.emoji === given ? null : r.emoji)} className="flex h-6 items-center gap-1 rounded-full border-2 border-background bg-muted px-1.5 text-xs font-semibold">{r.emoji}{r.people.length > 1 && r.people.length}</button>)}
          </div>
        )}
        {m.status === "failed" && <button type="button" onClick={onRetry} className="mt-1 flex items-center gap-1 text-xs font-medium text-brand"><CircleAlert className="size-3.5" />Didn’t send. Tap to try again</button>}
      </div>
      {canAct && <button type="button" onClick={() => onOpen(!open)} aria-label="React or reply" aria-expanded={open} className={cn("hidden size-8 shrink-0 place-items-center self-center rounded-full text-muted-foreground opacity-0 transition-opacity group-hover/m:opacity-100 hover:bg-foreground/8 hover:text-foreground focus-visible:opacity-100 sm:grid", mine && "-order-1")}><SmilePlus className="size-4.5" /></button>}
    </div>
  );
}

function TrackBubble({ m, song, mine, queue }: { m: ChatMessage; song: Song; mine: boolean; queue: Song[] }) {
  return (
    <div className="relative w-60 max-w-full overflow-hidden rounded-3xl bg-black text-white">
      <Cover title={song.title} src={song.thumbnailUrl} sizes="240px" className="rounded-none" />
      <div className="flex items-center gap-3 p-3.5">
        <div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm leading-tight font-bold">{song.title}</p><p className="mt-0.5 truncate text-xs text-white/70">{song.artist}</p></div>
        {/* Whoever shared it earns points when someone plays it. */}
        <span onClickCapture={() => { if (!mine && !m.status) void quick("sharePlayed", m.id).catch(() => {}); }}><SongButton song={song} queue={queue} className="size-11" /></span>
        <SongMenu song={song} tone="onDark" className="-mr-2 -ml-1.5" />
      </div>
    </div>
  );
}

function PostBubble({ m, bubble }: { m: ChatMessage; bubble: string }) {
  const post = m.post;
  return (
    <>
      {post ? (
        <Link href={`/dashboard/people/post/${post.id}`} prefetch={false} className="block w-60 max-w-full overflow-hidden rounded-3xl bg-muted">
          {post.card ? <CharacterArt look={post.card.character.look} className="w-full" /> : <span className="flex">{post.tracks.map((t) => <Cover key={t.youtubeId} title={t.title} src={t.thumbnailUrl} sizes="240px" className="flex-1 rounded-none" />)}</span>}
          <span className="block p-3.5"><span className="block truncate text-sm font-bold">{post.kind === "battle" ? "Which one wins?" : (post.card?.title ?? post.tracks[0].title)}</span><span className="block truncate text-xs text-muted-foreground">{post.by ? `Posted by ${post.by.name}` : "Today’s battle"}</span></span>
        </Link>
      ) : <p className="rounded-3xl border border-border px-4 py-2 text-sm text-muted-foreground italic">This post isn’t available</p>}
      {m.body && <p className={cn(bubble, "mt-1 px-4 py-2 text-[15px] leading-snug break-words whitespace-pre-wrap")}>{m.body}</p>}
    </>
  );
}
