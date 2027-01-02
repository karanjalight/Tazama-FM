"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, CassetteTape, Headphones, Loader2, LogOut, Play } from "lucide-react";
import { toast } from "sonner";

import { leaveGroupAction, listenTogetherAction, mixtapeAction, reactAction, sendMessageAction, unsendAction, uploadVoiceNoteAction } from "@/app/dashboard/chats/actions";
import { Equalizer } from "@/components/brand/equalizer";
import { refreshCounts } from "@/components/notifications/notification-provider";
import { usePlayer } from "@/components/player/player-provider";
import { SongButton } from "@/components/social/buttons";
import { SOFT, SOLID } from "@/components/social/pills";
import { Pane } from "@/components/social/pane";
import { PersonLine } from "@/components/social/person-card";
import { SongLine } from "@/components/social/song-picker";
import type { ChatMessage, ConversationSummary, SendMessageInput, ThreadPage } from "@/lib/chats/types";
import { mergeMessages } from "@/lib/chats/merge";
import { useLiveThread } from "@/lib/chats/use-live-thread";
import { readSong, toTrack } from "@/lib/social/song";
import type { Person, Song } from "@/lib/social/types";
import { quick } from "@/lib/quick";
import { cn } from "@/lib/utils";
import { ChatAvatar } from "./chat-avatar";
import { Composer } from "./composer";
import { Message } from "./message";

const GAP = 10 * 60_000;
const ICON = "grid size-10 shrink-0 place-items-center rounded-full hover:bg-foreground/8 disabled:opacity-50";

function dayLabel(iso: string): string {
  const [d, now] = [new Date(iso), new Date()];
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString("en-GB", days < 7 ? { weekday: "long" } : { day: "numeric", month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const inWords = (m: ChatMessage) => m.body || m.track?.title || { text: "", track: "A song", voice: "Voice note", room: "Listening room", post: "A post" }[m.kind];

export function Thread({ chat, people, viewerId, first, blocked }: { chat: ConversationSummary; people: Person[]; viewerId: string; first: ThreadPage; blocked: boolean }) {
  const router = useRouter();
  const player = usePlayer();
  const { messages, setMessages, read, more, older, refresh, typing, poke, typed } = useLiveThread(chat.id, viewerId, first);
  const playVoice = useSearchParams().get("playVoice");
  const [reply, setReply] = React.useState<ChatMessage | null>(null);
  const [active, setActive] = React.useState<string | null>(null);
  const [pane, setPane] = React.useState<"mixtape" | "people" | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [opening, startRoom] = React.useTransition();
  const list = React.useRef<HTMLDivElement>(null);
  const stuck = React.useRef(true);
  const unsentInput = React.useRef(new Map<string, SendMessageInput>());

  const faces = new Map(people.map((p) => [p.id, p]));
  const nameOf = (id: string) => (id === viewerId ? "You" : (faces.get(id)?.name.split(" ")[0] ?? "Someone"));
  const songs: Song[] = [...new Map(messages.flatMap((m) => (m.track ? [[m.track.youtubeId, m.track] as const] : []))).values()];
  const other = chat.kind === "dm" ? people[0] : undefined;

  // Stay at the bottom as messages arrive, unless they've scrolled up to read.
  const lastId = messages.at(-1)?.id;
  React.useLayoutEffect(() => {
    if (stuck.current) list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [lastId, messages, typing.length]);

  // Seeing a message reads it, and tells the other side.
  const theirs = messages.filter((m) => m.senderId !== viewerId).at(-1)?.id;
  React.useEffect(() => {
    const see = () => {
      if (document.visibilityState !== "visible") return;
      void quick("read", chat.id).then(() => { poke(); refreshCounts(); }, () => {});
    };
    see();
    document.addEventListener("visibilitychange", see);
    return () => document.removeEventListener("visibilitychange", see);
  }, [chat.id, theirs, poke]);

  const deliver = React.useCallback(async (temp: string, input: SendMessageInput) => {
    const res = await sendMessageAction(chat.id, input).catch(() => null);
    if (res?.message) {
      const sent = res.message;
      setMessages((all) => mergeMessages(all.filter((m) => m.id !== temp), [sent]));
      unsentInput.current.delete(temp);
      poke();
    } else setMessages((all) => all.map((m) => (m.id === temp ? { ...m, status: "failed" } : m)));
  }, [chat.id, poke, setMessages]);

  function send(input: SendMessageInput) {
    const temp = crypto.randomUUID();
    const full = { ...input, replyTo: reply?.id };
    unsentInput.current.set(temp, full);
    stuck.current = true;
    setMessages((all) => [...all, {
      id: temp, conversationId: chat.id, senderId: viewerId, kind: input.kind, body: input.body ?? null, track: input.track ? readSong(input.track) : null, voice: null, room: null, post: null, story: null,
      replyTo: reply && { id: reply.id, senderId: reply.senderId, text: inWords(reply) }, reactions: [], deleted: false, createdAt: new Date().toISOString(), status: "sending",
    }]);
    setReply(null);
    void deliver(temp, full);
  }

  async function sendVoice(blob: Blob, mimeType: string, durationMs: number) {
    const form = new FormData();
    form.set("conversationId", chat.id);
    form.set("durationMs", String(Math.round(durationMs)));
    form.set("audio", blob, `voice.${mimeType.includes("ogg") ? "ogg" : "webm"}`);
    const res = await uploadVoiceNoteAction(form).catch(() => null);
    if (!res?.message) return void toast.error("That voice note didn’t send. Please try again.");
    stuck.current = true;
    setMessages((all) => mergeMessages(all, [res.message!]));
    poke();
  }

  async function react(m: ChatMessage, emoji: string | null) {
    setMessages((all) => all.map((x) => {
      if (x.id !== m.id) return x;
      const rest = x.reactions.map((r) => ({ ...r, people: r.people.filter((p) => p !== viewerId) })).filter((r) => r.people.length);
      const same = rest.find((r) => r.emoji === emoji);
      return { ...x, reactions: !emoji ? rest : same ? rest.map((r) => (r === same ? { ...r, people: [...r.people, viewerId] } : r)) : [...rest, { emoji, people: [viewerId] }] };
    }));
    if ((await reactAction(m.id, emoji).catch(() => null))?.ok) poke();
    else { toast.error("That didn’t go through."); void refresh(); }
  }

  async function unsend(m: ChatMessage) {
    if (!(await unsendAction(m.id).catch(() => null))?.ok) return void toast.error("That message couldn’t be unsent.");
    setMessages((all) => all.map((x) => (x.id === m.id ? { ...x, deleted: true, body: null, track: null, voice: null, room: null, post: null, story: null, reactions: [] } : x)));
    poke();
  }

  const together = () => startRoom(async () => {
    const song = player.currentTrack ?? songs.at(-1) ?? null;
    const res = await listenTogetherAction(chat.id, song).catch(() => null);
    if (!res?.message) return void toast.error("The room couldn’t be opened. Please try again.");
    stuck.current = true;
    setMessages((all) => mergeMessages(all, [res.message!]));
    poke();
    toast.success("Your room is open.", { action: { label: "Go in", onClick: () => router.push(`/dashboard/live/${res.slug}`) } });
  });

  async function loadOlder() {
    const el = list.current;
    const from = el ? el.scrollHeight - el.scrollTop : 0;
    setLoading(true);
    stuck.current = false;
    await older();
    setLoading(false);
    requestAnimationFrame(() => el?.scrollTo({ top: el.scrollHeight - from }));
  }

  // "Seen" goes under the last of your messages they've reached.
  const sent = messages.filter((m) => m.senderId === viewerId && !m.status);
  const lastSent = sent.at(-1);
  const seenBy = lastSent ? read.filter((r) => r.readAt >= lastSent.createdAt).map((r) => nameOf(r.id)) : [];
  const typers = typing.filter((id) => id !== viewerId && faces.has(id));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2 border-b border-border px-2 py-2 sm:px-4">
        <Link href="/dashboard/chats" aria-label="Back to chats" className={cn(ICON, "md:hidden")}><ChevronLeft className="size-6" /></Link>
        <ChatAvatar chat={{ kind: chat.kind, people }} className="size-11" />
        <div className="min-w-0 flex-1">
          {other ? <Link href={`/dashboard/people/${other.handle}`} className="block truncate font-bold hover:underline">{other.name}</Link> : <button type="button" onClick={() => setPane("people")} className="block max-w-full truncate text-left font-bold hover:underline">{chat.name}</button>}
          {other?.last?.live ? (
            <button type="button" onClick={() => player.play(toTrack(other.last!), [toTrack(other.last!)])} className="flex max-w-full items-center gap-1.5 text-xs text-green-700 hover:underline dark:text-play"><Equalizer playing bars={3} className="h-2.5 shrink-0" barClassName="bg-current" /><span className="truncate">Listening to {other.last.title}</span></button>
          ) : <p className="truncate text-xs text-muted-foreground">{other ? other.character.title : `${people.length + 1} people`}</p>}
        </div>
        {!blocked && <button type="button" onClick={together} disabled={opening} aria-label="Listen together" title="Listen together" className={cn(SOFT, "px-3")}>{opening ? <Loader2 className="size-4.5 animate-spin" /> : <Headphones className="size-4.5" />}<span className="hidden lg:inline">Listen together</span></button>}
        <button type="button" onClick={() => setPane("mixtape")} aria-label="Mixtape: every song in this chat" title="Mixtape" className={ICON}><CassetteTape className="size-5.5" /></button>
      </header>

      <div ref={list} onScroll={(e) => { const el = e.currentTarget; stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4">
        {more && <button type="button" onClick={() => void loadOlder()} disabled={loading} className={cn(SOFT, "mx-auto mb-4 flex h-8")}>{loading && <Loader2 className="size-4 animate-spin" />}Earlier messages</button>}
        {!messages.length && !blocked && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <ChatAvatar chat={{ kind: chat.kind, people }} className="size-28" />
            <p className="mt-4 text-xl font-bold">{chat.name}</p>
            <p className="mt-1 max-w-72 text-sm text-muted-foreground">{other?.match?.artists.length ? `You both play ${other.match.artists.slice(0, 2).join(" and ")}. Good place to start.` : "A song says more than hello."}</p>
          </div>
        )}
        {messages.map((m, i) => {
          const [prev, next] = [messages[i - 1], messages[i + 1]];
          const day = dayLabel(m.createdAt);
          const newDay = !prev || dayLabel(prev.createdAt) !== day;
          const apart = (a?: ChatMessage, b?: ChatMessage) => !a || !b || a.senderId !== b.senderId || Date.parse(b.createdAt) - Date.parse(a.createdAt) > GAP;
          const startsRun = newDay || apart(prev, m);
          const endsRun = apart(m, next) || (next && dayLabel(next.createdAt) !== day);
          const mine = m.senderId === viewerId;
          return (
            <div key={m.id} className={startsRun ? "mt-4 first:mt-0" : "mt-1"}>
              {newDay && <p className="mb-3 text-center text-xs font-semibold text-muted-foreground" suppressHydrationWarning>{day}</p>}
              <Message
                m={m} mine={mine} viewerId={viewerId} by={faces.get(m.senderId)} showName={chat.kind === "group" && !mine && startsRun} last={Boolean(endsRun)} playVoice={m.id === playVoice} songs={songs} quoted={nameOf}
                open={active === m.id} onOpen={(o) => setActive(o ? m.id : null)} onReply={() => setReply(m)} onReact={(e) => void react(m, e)} onUnsend={() => void unsend(m)}
                onRetry={() => { const input = unsentInput.current.get(m.id); if (input) { setMessages((all) => all.map((x) => (x.id === m.id ? { ...x, status: "sending" } : x))); void deliver(m.id, input); } }}
              />
              {endsRun && !m.status && <p suppressHydrationWarning className={cn("mt-1 text-[11px] text-muted-foreground", mine ? "text-right" : "ml-11")}>{clock(m.createdAt)}{m.id === lastSent?.id && seenBy.length > 0 && (chat.kind === "dm" ? " · Seen" : ` · Seen by ${seenBy.length === people.length ? "everyone" : seenBy.join(", ")}`)}</p>}
            </div>
          );
        })}
        {typers.length > 0 && <div className="mt-4 flex items-center gap-2" role="status"><span className="flex h-9 items-center gap-1 rounded-3xl bg-muted px-4">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-foreground/50" style={{ animationDelay: `${i * 120}ms` }} />)}</span><span className="text-xs text-muted-foreground">{typers.map(nameOf).join(", ")} typing</span></div>}
      </div>

      {blocked ? <p className="border-t border-border p-4 text-center text-sm text-muted-foreground">You can’t send messages in this chat.</p> : (
        <Composer reply={reply && { name: reply.senderId === viewerId ? "yourself" : nameOf(reply.senderId), text: inWords(reply) }} onCancelReply={() => setReply(null)} onText={(body) => send({ kind: "text", body })} onSong={(s) => send({ kind: "track", track: s })} onVoice={sendVoice} onTyping={typed} />
      )}

      {pane === "mixtape" && <Mixtape chatId={chat.id} nameOf={nameOf} onClose={() => setPane(null)} />}
      {pane === "people" && (
        <Pane title={chat.name} onClose={() => setPane(null)}>
          <div className="min-h-32 flex-1 overflow-y-auto">{people.map((p) => <PersonLine key={p.id} person={p} />)}</div>
          <button type="button" className={cn(SOFT, "mt-3 text-brand")} onClick={async () => { if ((await leaveGroupAction(chat.id)).ok) { router.push("/dashboard/chats"); } else toast.error("That didn’t work. Please try again."); }}><LogOut className="size-4" />Leave group</button>
        </Pane>
      )}
    </div>
  );
}

/** Every song anyone has sent here, as one playlist. */
function Mixtape({ chatId, nameOf, onClose }: { chatId: string; nameOf: (id: string) => string; onClose: () => void }) {
  const { play } = usePlayer();
  const [songs, setSongs] = React.useState<(Song & { by: string })[] | null>(null);
  React.useEffect(() => { void mixtapeAction(chatId).then(setSongs, () => setSongs([])); }, [chatId]);
  return (
    <Pane title="Your mixtape" onClose={onClose}>
      <p className="-mt-3 mb-3 text-sm text-muted-foreground">Every song sent in this chat.</p>
      {songs && songs.length > 0 && <button type="button" onClick={() => play(toTrack(songs[0]), songs.map(toTrack))} className={cn(SOLID, "mb-2 self-start")}><Play className="size-4 fill-current" />Play all {songs.length}</button>}
      <div className="-mx-2 min-h-56 flex-1 overflow-y-auto">
        {songs === null && <Loader2 className="mx-auto mt-10 size-5 animate-spin text-muted-foreground" />}
        {songs?.length === 0 && <p className="px-6 py-10 text-center text-sm text-muted-foreground">Nothing on it yet. Send a song to start the tape.</p>}
        {songs?.map((s) => <SongLine menu key={s.youtubeId} song={s} note={`from ${nameOf(s.by) === "You" ? "you" : nameOf(s.by)}`}><SongButton song={s} queue={songs} className="size-9 shadow-none" /></SongLine>)}
      </div>
    </Pane>
  );
}
