"use client";

import * as React from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { toast } from "sonner";

import { usePlayer, type RoomDriver } from "@/components/player/player-provider";
import { allowedDrift, isOverdue, positionAt, readClock, withPending, type Clock } from "@/lib/live/clock";
import type { LiveAct, LiveMessage, LiveState } from "@/lib/live/types";
import { REACTION_EMOJIS } from "@/lib/rooms/channel";
import { toTrack } from "@/lib/social/song";
import type { Song } from "@/lib/social/types";
import { createClient } from "@/lib/supabase/client";

const POLL = 12_000;
const TUNE = 2_000;

export interface Float { id: number; emoji: string; by: string }

interface LiveValue {
  /** The room you're in, with anything you've just done already in it. */
  live: LiveState | null;
  messages: LiveMessage[];
  /** Playing along with everyone, rather than your own thing. */
  synced: boolean;
  /** You pressed pause; the room goes on without you. */
  held: boolean;
  /** The browser wants a tap before it makes any sound. */
  blocked: boolean;
  online: boolean;
  floats: Float[];
  enter: (first: LiveState) => void;
  leave: () => void;
  /** Play along from wherever the room is now. */
  listen: () => void;
  goSolo: () => void;
  say: (text: string) => void;
  resend: (id: string) => void;
  request: (song: Song) => Promise<void>;
  vote: (id: string, on: boolean) => void;
  act: (a: LiveAct) => Promise<boolean>;
  react: (emoji: string) => void;
  /** Where the room's song is this moment, in milliseconds. */
  position: () => number;
}

const Ctx = React.createContext<LiveValue | null>(null);
export function useLive(): LiveValue {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useLive must be used within <LiveProvider>.");
  return v;
}

// The full-screen player is drawn by the player, outside this provider, and its song menu needs the room too.
let shared: LiveValue | null = null;
const watchers = new Set<() => void>();
const share = (v: LiveValue | null) => {
  shared = v;
  watchers.forEach((w) => w());
};
const watch = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};
/** The same from anywhere on the page, or null where there are no live rooms. */
export const useLiveIfAny = () => React.useSyncExternalStore(watch, () => shared, () => null);

type Patch = { id: number; change: (s: LiveState) => LiveState };
let count = 0;

/** What a tap should look like before the server has answered. */
function preview(a: LiveAct): Patch["change"] | null {
  switch (a.do) {
    case "vote": case "unvote": {
      const on = a.do === "vote";
      return (s) => ({ ...s, queue: s.queue.map((q) => (q.id === a.id && q.mine !== on ? { ...q, mine: on, votes: q.votes + (on ? 1 : -1) } : q)) });
    }
    case "request": return (s) => (s.queue.some((q) => q.id === a.id || q.track.youtubeId === a.track.youtubeId) ? s : { ...s, queue: [...s.queue, { id: a.id, track: a.track, by: s.me, votes: 1, mine: true }] });
    case "unqueue": return (s) => ({ ...s, queue: s.queue.filter((q) => q.id !== a.id) });
    case "unsay": return (s) => ({ ...s, messages: s.messages.filter((m) => m.id !== a.id) });
    case "skip": return (s) => (s.playback.version !== a.version || s.playback.skips.includes(s.me) ? s : { ...s, playback: { ...s.playback, skips: [...s.playback.skips, s.me] } });
    default: return null;
  }
}

/**
 * The live room you're in, wherever you are in the dashboard. It keeps time
 * with the server and steers the one player; people's devices only nudge each
 * other over the channel, and everything is read from the server, which checks
 * who's asking. Losing the connection pauses nothing: the clock carries on, and
 * what you wrote goes out when you're back.
 */
export function LiveProvider({ children }: { children: React.ReactNode }) {
  const player = usePlayer();
  const playerRef = React.useRef(player);
  React.useEffect(() => { playerRef.current = player; });

  const [state, setState] = React.useState<LiveState | null>(null);
  const [patches, setPatches] = React.useState<Patch[]>([]);
  const [outbox, setOutbox] = React.useState<LiveMessage[]>([]);
  const [synced, setSynced] = React.useState(true);
  const [held, setHeld] = React.useState(false);
  const [blocked, setBlocked] = React.useState(false);
  const [online, setOnline] = React.useState(true);
  const [floats, setFloats] = React.useState<Float[]>([]);

  const now = React.useRef<LiveState | null>(null);
  const clock = React.useRef<Clock | null>(null);
  const channel = React.useRef<RealtimeChannel | null>(null);
  /** Which turn of which room is loaded in the player; null when it isn't ours. */
  const tuned = React.useRef<string | null>(null);
  const ended = React.useRef<number | null>(null);

  const serverNow = React.useCallback(() => Date.now() + (clock.current?.offset ?? 0), []);

  const take = React.useCallback((next: LiveState, sent?: number) => {
    if (now.current?.room.slug !== next.room.slug) return;
    // The page itself took an unknown while to arrive, so its time is only a first guess.
    if (sent === undefined) clock.current ??= { offset: next.now - Date.now(), trip: Infinity, at: Date.now() };
    else clock.current = readClock(clock.current, sent, Date.now(), next.now);
    if (next.now < now.current.now) return; // an older answer that took the long way round
    now.current = next;
    setState(next);
  }, []);

  // ── staying up to date ───────────────────────────────────────────────────
  const busy = React.useRef<"no" | "yes" | "again">("no");
  const again = React.useRef<number | undefined>(undefined);
  const refresh = React.useCallback(async function look(): Promise<void> {
    const at = now.current;
    if (!at) return;
    if (busy.current !== "no") { busy.current = "again"; return; }
    busy.current = "yes";
    window.clearTimeout(again.current);
    const slug = at.room.slug;
    const p = playerRef.current;
    const length = at.playback.durationMs === null && p.isRoom && p.isPlaying && p.currentTrack?.youtubeId === at.playback.track?.youtubeId ? Math.round(p.durationMs) : 0;
    const sent = Date.now();
    const res = await fetch(`/api/live/${slug}${length ? `?v=${at.playback.version}&d=${length}` : ""}`, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
    const next = res?.ok ? ((await res.json().catch(() => null)) as LiveState | null) : null;
    const more = (busy.current as string) === "again";
    busy.current = "no";
    if (now.current?.room.slug !== slug) return void (now.current && look());
    if (next) { take(next, sent); setOnline(true); }
    else if (res?.status === 404) { now.current = null; setState(null); playerRef.current.releaseRoom(true); tuned.current = null; toast("This room isn’t open to you any more."); return; }
    else { setOnline(false); again.current = window.setTimeout(() => void look(), 3_000); return; }
    if (more) void look();
  }, [take]);

  const poke = React.useCallback(() => void channel.current?.send({ type: "broadcast", event: "poke", payload: {} }), []);

  const post = React.useCallback(async (a: LiveAct): Promise<{ answer: string } | null> => {
    const slug = now.current?.room.slug;
    if (!slug) return null;
    const change = preview(a);
    const id = ++count;
    if (change) setPatches((all) => [...all, { id, change }]);
    const sent = Date.now();
    const res = await fetch(`/api/live/${slug}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a), signal: AbortSignal.timeout(20_000) }).catch(() => null);
    const out = (await res?.json().catch(() => null)) as { answer?: string; state?: LiveState | null } | null;
    if (out?.state) take(out.state, sent);
    if (change) setPatches((all) => all.filter((p) => p.id !== id));
    if (!out?.answer) return null;
    setOnline(true);
    poke();
    return { answer: out.answer };
  }, [take, poke]);

  const roomId = state?.status === "in" ? state.room.id : null;
  const inside = state !== null;
  React.useEffect(() => {
    if (!inside) return;
    const tick = window.setInterval(() => void refresh(), POLL);
    const look = () => { if (document.visibilityState === "visible") void refresh(); };
    const gone = () => { const s = now.current; if (s) navigator.sendBeacon?.(`/api/live/${s.room.slug}`, new Blob([JSON.stringify({ do: "leave" })], { type: "application/json" })); };
    const off = () => setOnline(false);
    window.addEventListener("online", look);
    window.addEventListener("offline", off);
    window.addEventListener("pagehide", gone);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(again.current);
      window.removeEventListener("online", look);
      window.removeEventListener("offline", off);
      window.removeEventListener("pagehide", gone);
      document.removeEventListener("visibilitychange", look);
    };
  }, [inside, refresh]);

  const float = React.useCallback((emoji: string, by: string) => {
    const id = ++count;
    setFloats((all) => [...all.slice(-24), { id, emoji, by }]);
    window.setTimeout(() => setFloats((all) => all.filter((f) => f.id !== id)), 2_600);
  }, []);

  React.useEffect(() => {
    if (!roomId) return;
    const supabase = createClient();
    let soon: number | undefined;
    const live = supabase.channel(`live:${roomId}`, { config: { broadcast: { self: false } } });
    channel.current = live;
    live
      // A burst of nudges is one look.
      .on("broadcast", { event: "poke" }, () => { window.clearTimeout(soon); soon = window.setTimeout(() => void refresh(), 60 + Math.random() * 120); })
      .on("broadcast", { event: "react" }, ({ payload }) => {
        if (REACTION_EMOJIS.includes(payload?.emoji) && now.current?.here.includes(payload?.by)) float(payload.emoji, payload.by);
      })
      .subscribe((status) => { if (status === "SUBSCRIBED") live.send({ type: "broadcast", event: "poke", payload: {} }); });
    return () => { window.clearTimeout(soon); channel.current = null; void supabase.removeChannel(live); };
  }, [roomId, refresh, float]);

  // ── the music ────────────────────────────────────────────────────────────
  const driver = React.useMemo<RoomDriver>(() => ({
    onEnded: (dead) => {
      const v = now.current?.playback.version;
      if (v === undefined) return;
      ended.current = v;
      void post(dead ? { do: "skip", version: v } : { do: "ended", version: v });
    },
    onToggle: () => toggleRef.current(),
    onTakeover: () => {
      tuned.current = null;
      setSynced(false);
      toast("Playing your own music. You’re still in the room.", { action: { label: "Sync back", onClick: () => listenRef.current() } });
    },
  }), [post]);

  const tune = React.useCallback((fresh: boolean) => {
    const s = now.current;
    const track = s?.playback.track;
    if (!s || !track || s.status !== "in") return;
    const key = `${s.room.id}:${s.playback.version}`;
    if (!fresh && tuned.current === key) return;
    const at = serverNow();
    if (isOverdue(s.playback, at)) return void refresh();
    tuned.current = key;
    playerRef.current.playRoom(toTrack(track), positionAt(s.playback, at), driver);
  }, [driver, refresh, serverNow]);

  const listen = React.useCallback(() => {
    setHeld(false);
    setBlocked(false);
    setSynced(true);
    if (now.current?.playback.isPlaying && !now.current.spent) tune(true);
  }, [tune]);

  const toggle = React.useCallback(() => {
    if (!playerRef.current.isPlaying) return listen();
    playerRef.current.pause();
    tuned.current = null;
    setHeld(true);
  }, [listen]);
  const toggleRef = React.useRef(toggle);
  const listenRef = React.useRef(listen);
  React.useEffect(() => { toggleRef.current = toggle; listenRef.current = listen; });

  const playing = !!state && state.status === "in" && state.playback.isPlaying && !!state.playback.track && !state.spent;
  const version = state?.playback.version;
  const elsewhere = player.isPreviewing;
  React.useEffect(() => {
    // The room closed, or you were taken out of it: its music stops with it.
    if (!roomId && tuned.current) { playerRef.current.releaseRoom(true); tuned.current = null; }
    if (!synced || held || elsewhere || !roomId) return;
    if (playing) tune(false);
    else if (tuned.current) { playerRef.current.pause(); tuned.current = null; }
  }, [roomId, version, playing, synced, held, elsewhere, tune]);

  React.useEffect(() => {
    if (!roomId || !synced || held || !playing) return;
    let silent = 0;
    let jumps: number[] = [];
    const t = window.setInterval(() => {
      const p = playerRef.current;
      const s = now.current;
      if (!s || !tuned.current || !p.isRoom || p.isPreviewing) return;
      if (ended.current === s.playback.version) {
        // Nobody has moved the room on yet, so ask again.
        void post({ do: "ended", version: s.playback.version });
        return;
      }
      if (!p.isPlaying) {
        silent += TUNE;
        if (silent >= 6_000) setBlocked(true);
        return;
      }
      silent = 0;
      setBlocked(false);
      const target = positionAt(s.playback, serverNow());
      const length = s.playback.durationMs ?? p.durationMs;
      if (p.isBuffering || (length > 0 && target > length - 2_000)) return;
      jumps = jumps.filter((j) => Date.now() - j < 60_000);
      if (Math.abs(target - p.positionMs) < allowedDrift(jumps.length) || Date.now() - (jumps.at(-1) ?? 0) < 5_000) return;
      jumps.push(Date.now());
      // Land slightly ahead: the jump itself takes a moment.
      p.seekTo(target + 250);
    }, TUNE);
    return () => window.clearInterval(t);
  }, [roomId, synced, held, playing, post, serverNow]);

  // ── coming and going ─────────────────────────────────────────────────────
  const forget = React.useCallback(() => {
    const old = now.current;
    if (!old) return;
    poke();
    void fetch(`/api/live/${old.room.slug}`, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ do: "leave" }) }).then(poke, () => {});
    now.current = null;
    clock.current = null;
    tuned.current = null;
    ended.current = null;
    setPatches([]);
    setOutbox([]);
    setFloats([]);
  }, [poke]);

  const leave = React.useCallback(() => {
    forget();
    setState(null);
    playerRef.current.releaseRoom(true);
  }, [forget]);

  const enter = React.useCallback((first: LiveState) => {
    if (now.current?.room.slug === first.room.slug) { take(first); return void refresh(); }
    forget();
    now.current = { ...first, now: 0 };
    take(first);
    setSynced(true);
    setHeld(false);
    setBlocked(false);
    void refresh();
  }, [forget, refresh, take]);

  const goSolo = React.useCallback(() => {
    setSynced(false);
    setHeld(false);
    tuned.current = null;
    playerRef.current.releaseRoom();
  }, []);

  // ── talking ──────────────────────────────────────────────────────────────
  // One after another, so quick messages keep their order.
  const line = React.useRef<Promise<unknown>>(Promise.resolve());
  const send = React.useCallback((m: LiveMessage) => {
    setOutbox((all) => [...all.filter((x) => x.id !== m.id), { ...m, status: "sending" }]);
    line.current = line.current.then(async () => {
      const res = await post({ do: "say", id: m.id, text: m.body });
      if (res?.answer === "ok") return setOutbox((all) => all.filter((x) => x.id !== m.id));
      if (res?.answer === "slow") toast("Easy! Give it a few seconds and try again.");
      if (res?.answer === "gone") void refresh();
      if (!res) setOnline(false);
      setOutbox((all) => all.map((x) => (x.id === m.id ? { ...x, status: "failed" } : x)));
    });
  }, [post, refresh]);

  const say = React.useCallback((text: string) => {
    const s = now.current;
    const body = text.trim().slice(0, 500);
    if (s && body) send({ id: crypto.randomUUID(), by: s.me, kind: "text", body, track: null, queueId: null, at: serverNow() });
  }, [send, serverNow]);

  const outboxRef = React.useRef(outbox);
  React.useEffect(() => { outboxRef.current = outbox; });
  const resend = React.useCallback((id: string) => { const m = outboxRef.current.find((x) => x.id === id); if (m) send(m); }, [send]);
  // Back from the tunnel: whatever didn't go out, goes out.
  const wasOnline = React.useRef(true);
  React.useEffect(() => {
    if (online && !wasOnline.current) for (const m of outboxRef.current.filter((x) => x.status === "failed")) send(m);
    wasOnline.current = online;
  }, [online, send]);

  const act = React.useCallback(async (a: LiveAct) => {
    const res = await post(a);
    if (res?.answer === "ok" || res?.answer === "already") return true;
    toast(res ? "That didn’t work. It may have changed already." : "No connection right now. Try again in a moment.");
    return false;
  }, [post]);

  const request = React.useCallback(async (song: Song) => {
    const res = await post({ do: "request", id: crypto.randomUUID(), track: song });
    toast(!res ? "No connection right now. Try again in a moment."
      : res.answer === "ok" ? `“${song.title}” is lined up in ${now.current?.room.name ?? "the room"}.`
      : res.answer === "already" ? "Someone beat you to it, so we added your vote."
      : res.answer === "many" ? "You have 10 songs lined up. Let a few play first."
      : "That didn’t go through.");
  }, [post]);

  const vote = React.useCallback((id: string, on: boolean) => void act({ do: on ? "vote" : "unvote", id }), [act]);

  const react = React.useCallback((emoji: string) => {
    const me = now.current?.me;
    if (!me) return;
    float(emoji, me);
    void channel.current?.send({ type: "broadcast", event: "react", payload: { by: me, emoji } });
  }, [float]);

  const position = React.useCallback(() => (now.current ? positionAt(now.current.playback, serverNow()) : 0), [serverNow]);

  const live = React.useMemo(() => state && patches.reduce((s, p) => p.change(s), state), [state, patches]);
  const messages = React.useMemo(() => withPending(live?.messages ?? [], outbox), [live, outbox]);
  const value = React.useMemo<LiveValue>(
    () => ({ live, messages, synced, held, blocked, online, floats, enter, leave, listen, goSolo, say, resend, request, vote, act, react, position }),
    [live, messages, synced, held, blocked, online, floats, enter, leave, listen, goSolo, say, resend, request, vote, act, react, position],
  );
  React.useEffect(() => share(value), [value]);
  React.useEffect(() => () => share(null), []);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
