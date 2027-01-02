"use client";

import * as React from "react";

import { useLikes } from "@/components/likes/likes-provider";
import {
  buildOrder,
  nextOrderPos,
  nextRepeat,
  prevOrderPos,
  type Repeat,
} from "./queue";
import {
  ensureApi,
  YT_FATAL_ERRORS,
  YT_STATE,
  type YTPlayer,
} from "./yt";
import { PlayerStage } from "./player-stage";
import { quick } from "@/lib/quick";
import { recordRecent } from "./recent";

/** The minimal track shape the player needs (a catalog `Track` satisfies it). */
export interface PlayerTrack {
  id: string;
  youtubeId: string;
  title: string;
  artist: string | null;
  thumbnailUrl: string | null;
}

/** What a live room wants to know while it's choosing the music. */
export interface RoomDriver {
  /** The song finished, or can't be played here. */
  onEnded: (dead: boolean) => void;
  /** Play or pause was pressed: the room decides where to pick up. */
  onToggle: () => void;
  /** The listener put something else on. */
  onTakeover: () => void;
}

export interface PlayerContextValue {
  // ── now playing ──────────────────────────────────────────────────────────
  currentTrack: PlayerTrack | null;
  queue: PlayerTrack[];
  /** Index of the current track within `queue` (-1 when nothing is loaded). */
  queueIndex: number;
  /** Upcoming tracks in play order (after the current one), with queue index. */
  upNext: { track: PlayerTrack; index: number }[];

  // ── transport state ──────────────────────────────────────────────────────
  isPlaying: boolean;
  isBuffering: boolean;
  isReady: boolean;

  // ── progress (milliseconds) ──────────────────────────────────────────────
  positionMs: number;
  durationMs: number;

  // ── audio / modes ────────────────────────────────────────────────────────
  volume: number; // 0–100
  isMuted: boolean;
  repeat: Repeat;
  shuffle: boolean;

  // ── fullscreen / video view ──────────────────────────────────────────────
  /** Whether the fullscreen now-playing view is open. */
  isExpanded: boolean;
  /** Within fullscreen: showing the actual YouTube video (vs. album artwork). */
  videoMode: boolean;

  // ── discovery-feed preview mode ──────────────────────────────────────────
  /** True while a discovery-feed preview session is active. */
  isPreviewing: boolean;
  /**
   * True for the whole time a discover session is open — from enterPreview
   * until exitPreview — regardless of whether the currently-active card is
   * muted-previewing or has been committed (isPreviewing goes false on
   * commit; this does not). Drives PlayerStage's video visibility so the
   * shared iframe doesn't fade away the instant a card is committed.
   */
  isDiscoverSession: boolean;

  // ── endless radio + side queue panel ─────────────────────────────────────
  /** When on, the queue auto-tops-up from the viewer's genres (never stops). */
  autoRadio: boolean;
  /** Whether the right-hand Now Playing / Up Next panel is open (desktop). */
  isQueueOpen: boolean;

  /** A live room is choosing the songs, so skipping and seeking are off. */
  isRoom: boolean;

  // ── actions ──────────────────────────────────────────────────────────────
  /** Hand the player to a live room, starting this song part way in. */
  playRoom: (track: PlayerTrack, startMs: number, driver: RoomDriver) => void;
  /** Take the player back from a live room. The song carries on unless told to stop. */
  releaseRoom: (stop?: boolean) => void;
  pause: () => void;
  /** Load + play a track. Pass a list to make it the queue (jumps to `track`). */
  play: (track: PlayerTrack, queue?: PlayerTrack[]) => void;
  togglePlay: () => void;
  next: () => void;
  previous: () => void;
  seekTo: (ms: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleRepeat: () => void;
  toggleShuffle: () => void;
  /** Jump to a specific track in the current queue (Up Next list). */
  playQueueIndex: (queueIndex: number) => void;
  toggleAutoRadio: () => void;
  toggleQueue: () => void;
  /** Open the fullscreen view (optionally jumping straight to video). */
  expand: (opts?: { video?: boolean }) => void;
  collapse: () => void;
  toggleVideo: () => void;
  /** Snapshot whatever's playing and switch into muted preview mode. */
  enterPreview: () => void;
  /** Muted-load a mix's lead track (falls through the list on a fatal error). */
  previewTrack: (tracks: PlayerTrack[]) => void;
  /** Unmute and make this mix the real now-playing queue. */
  commitPreview: (tracks: PlayerTrack[]) => void;
  /** Leave preview mode, restoring whatever was playing before enterPreview. */
  exitPreview: () => void;
}

const PlayerContext = React.createContext<PlayerContextValue | null>(null);

export function usePlayer(): PlayerContextValue {
  const ctx = React.useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within <PlayerProvider>.");
  return ctx;
}

// ── Persisted preferences (volume / mute / repeat / shuffle) ────────────────
const STORAGE_KEY = "tz.player.prefs";
const DEFAULT_VOLUME = 80;

interface PlayerPrefs {
  volume: number;
  isMuted: boolean;
  repeat: Repeat;
  shuffle: boolean;
  autoRadio: boolean;
  isQueueOpen: boolean;
}

function readPrefs(): Partial<PlayerPrefs> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<PlayerPrefs>) : null;
  } catch {
    return null;
  }
}

function writePrefs(prefs: PlayerPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* storage full / blocked — preferences just won't persist */
  }
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(Math.max(n, lo), hi);
}

/** Best-effort: tell the server a video is unplayable so it stops surfacing. */
function reportUnplayable(youtubeId: string): void {
  fetch("/api/tracks/unplayable", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ youtubeId }),
    keepalive: true,
  }).catch(() => {
    /* catalog hygiene is non-critical; ignore failures */
  });
}

/** Everything the YT event callbacks need to read without stale closures. */
interface Latest {
  currentTrack: PlayerTrack | null;
  queue: PlayerTrack[];
  order: number[];
  orderPos: number;
  isPlaying: boolean;
  repeat: Repeat;
  shuffle: boolean;
  volume: number;
  isMuted: boolean;
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const stageRootRef = React.useRef<HTMLDivElement | null>(null);
  const playerRef = React.useRef<YTPlayer | null>(null);
  const readyRef = React.useRef(false);
  const pendingRef = React.useRef<{
    youtubeId: string;
    startSeconds?: number;
  } | null>(null);
  /** Set while a live room is choosing the songs. */
  const roomRef = React.useRef<RoomDriver | null>(null);
  const [isRoom, setIsRoom] = React.useState(false);
  /** Consecutive load errors — guards against looping a fully-dead queue. */
  const errorStreakRef = React.useRef(0);

  // ── discovery-feed preview mode ────────────────────────────────────────
  // While previewing, the raw iframe is driven directly (muted-loaded per
  // settled card) WITHOUT touching currentTrack/queue/order/orderPos — so
  // exiting preview has nothing to restore beyond the iframe itself.
  const previewingRef = React.useRef(false);
  const previewTracksRef = React.useRef<PlayerTrack[] | null>(null);
  const previewTrackIdxRef = React.useRef(0);
  const previewSnapshotRef = React.useRef<{
    track: PlayerTrack;
    positionMs: number;
    isPlaying: boolean;
    isMuted: boolean;
  } | null>(null);
  // Distinct from previewingRef above: previewingRef legitimately flips to
  // false the instant a card is committed (so the YT event callbacks — the
  // ENDED/onError guards below — correctly treat a committed track like
  // normal playback, e.g. advancing the real queue when it ends, rather
  // than looping it like a muted preview). But the discover feed itself is
  // still mounted and its full-screen surface still needs the shared
  // iframe visible for as long as ANY card — previewing OR committed — is
  // the thing occupying that surface. discoverSessionRef tracks that
  // broader span instead: set by enterPreview, cleared only by exitPreview
  // (never by commitPreview) — see PlayerStage, the only consumer.
  const discoverSessionRef = React.useRef(false);

  // now playing
  const [currentTrack, setCurrentTrack] = React.useState<PlayerTrack | null>(
    null,
  );
  const [queue, setQueue] = React.useState<PlayerTrack[]>([]);
  const [order, setOrder] = React.useState<number[]>([]);
  const [orderPos, setOrderPos] = React.useState(0);

  // transport
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [isBuffering, setIsBuffering] = React.useState(false);
  const [isReady, setIsReady] = React.useState(false);

  // progress
  const [positionMs, setPositionMs] = React.useState(0);
  const [durationMs, setDurationMs] = React.useState(0);

  // audio / modes (defaults; persisted prefs are hydrated after mount)
  const [volume, setVolumeState] = React.useState(DEFAULT_VOLUME);
  const [isMuted, setIsMuted] = React.useState(false);
  const [repeat, setRepeat] = React.useState<Repeat>("off");
  const [shuffle, setShuffle] = React.useState(false);

  // fullscreen / video view
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [videoMode, setVideoMode] = React.useState(false);

  // discovery-feed preview mode (mirrors previewingRef for consumers)
  const [isPreviewing, setIsPreviewingState] = React.useState(false);
  // mirrors discoverSessionRef for consumers (see its declaration above)
  const [isDiscoverSession, setIsDiscoverSession] = React.useState(false);

  // endless radio + side queue panel
  const [autoRadio, setAutoRadio] = React.useState(true);
  const [isQueueOpen, setIsQueueOpen] = React.useState(true);
  /** Guards against overlapping radio top-up fetches. */
  const radioFetchingRef = React.useRef(false);

  // A single "latest committed state" mirror so the (stable) YT event callbacks
  // never read stale closures. Synced after each commit — events fire async, so
  // one-render lag never applies; `play()` also writes it eagerly below.
  const latest = React.useRef<Latest>({
    currentTrack,
    queue,
    order,
    orderPos,
    isPlaying,
    repeat,
    shuffle,
    volume,
    isMuted,
  });
  React.useEffect(() => {
    latest.current = {
      currentTrack,
      queue,
      order,
      orderPos,
      isPlaying,
      repeat,
      shuffle,
      volume,
      isMuted,
    };
  });

  const { isDisliked } = useLikes();
  const dislikedRef = React.useRef(isDisliked);
  React.useEffect(() => {
    dislikedRef.current = isDisliked;
  }, [isDisliked]);

  const queueIndex = order[orderPos] ?? -1;

  // Upcoming tracks in play order (drives the right-hand "Up Next" panel).
  const upNext = React.useMemo(() => {
    const out: { track: PlayerTrack; index: number }[] = [];
    for (let p = orderPos + 1; p < order.length; p++) {
      const qi = order[p];
      const track = queue[qi];
      if (track && !isDisliked(track.youtubeId)) out.push({ track, index: qi });
    }
    return out;
  }, [order, orderPos, queue, isDisliked]);

  // ── low-level: hand a videoId to the player (or queue it until ready) ──────
  /**
   * `startSeconds` goes straight into `loadVideoById`, same reasoning as
   * `cueVideoById` below: loadVideoById is itself async, so a follow-up
   * seekTo() issued right after it races the load and can get silently
   * dropped, leaving a restored "was playing" track back at position 0.
   * Passing the position as part of the same load command is race-free.
   */
  const commandLoad = React.useCallback(
    (youtubeId: string, startSeconds?: number) => {
      const p = playerRef.current;
      if (readyRef.current && p) {
        p.loadVideoById(youtubeId, startSeconds); // autoplays
      } else {
        pendingRef.current = { youtubeId, startSeconds }; // apply as soon as onReady fires
      }
    },
    [],
  );

  // ── how much of each song is heard ────────────────────────────────────────
  // Skips and full listens are what the recommendations learn from.
  const playRef = React.useRef<{ id: Promise<string | null>; savedId: string | null; seconds: number; length: number } | null>(null);

  /** Save what's been heard so far. Later reports replace earlier ones. */
  const reportPlay = React.useCallback(() => {
    const p = playRef.current;
    if (!p) return;
    const send = (id: string | null) => {
      if (!id) return;
      const body = JSON.stringify({ id, listened: Math.round(p.seconds), length: Math.round(p.length) });
      // A beacon still goes out while the tab is closing.
      navigator.sendBeacon?.("/api/plays", new Blob([body], { type: "application/json" }));
    };
    // Synchronous when it can be: a closing tab doesn't wait for promises.
    if (p.savedId) send(p.savedId);
    else void p.id.then(send, () => {});
  }, []);

  const beginPlay = React.useCallback(
    (track: PlayerTrack, source: "dashboard" | "room" = "dashboard") => {
      reportPlay();
      const id = quick(
        "played",
        { youtubeId: track.youtubeId, title: track.title, artist: track.artist, thumbnailUrl: track.thumbnailUrl },
        source,
      );
      const entry = { id, savedId: null as string | null, seconds: 0, length: 0 };
      playRef.current = entry;
      id.then((v) => { entry.savedId = v; }, () => {});
    },
    [reportPlay],
  );

  React.useEffect(() => {
    // Phones often drop a page in the background without closing it.
    const away = () => document.visibilityState === "hidden" && reportPlay();
    window.addEventListener("pagehide", reportPlay);
    document.addEventListener("visibilitychange", away);
    return () => {
      window.removeEventListener("pagehide", reportPlay);
      document.removeEventListener("visibilitychange", away);
    };
  }, [reportPlay]);

  // ── play the track at a given play-order position ─────────────────────────
  const playOrderPos = React.useCallback(
    (pos: number) => {
      const { queue, order } = latest.current;
      const track = queue[order[pos]];
      if (!track) return;
      setOrderPos(pos);
      setCurrentTrack(track);
      setPositionMs(0);
      setDurationMs(0);
      setIsBuffering(true);
      commandLoad(track.youtubeId);
      beginPlay(track);
    },
    [commandLoad, beginPlay],
  );

  /** Advance to a position, or stop (pause in place) when `pos` is null. */
  const advanceTo = React.useCallback(
    (pos: number | null) => {
      if (pos === null) {
        playerRef.current?.pauseVideo();
        return;
      }
      // Songs they've disliked are stepped over; picking one by hand still plays it.
      const { queue, order, repeat } = latest.current;
      let to: number | null = pos;
      for (let i = 0; to !== null && dislikedRef.current(queue[order[to]]?.youtubeId ?? ""); i++) {
        to = i < order.length ? nextOrderPos(to, order.length, repeat === "off" ? "off" : "all") : null;
      }
      if (to === null) playerRef.current?.pauseVideo();
      else playOrderPos(to);
    },
    [playOrderPos],
  );

  // ── live rooms ────────────────────────────────────────────────────────────
  const playRoom = React.useCallback(
    (track: PlayerTrack, startMs: number, driver: RoomDriver) => {
      roomRef.current = driver;
      setIsRoom(true);
      errorStreakRef.current = 0;
      setQueue([track]);
      setOrder([0]);
      setOrderPos(0);
      const again = latest.current.currentTrack?.youtubeId === track.youtubeId;
      // Written now as well, so an event that fires straight away sees this song.
      Object.assign(latest.current, { queue: [track], order: [0], orderPos: 0, currentTrack: track });
      setCurrentTrack(track);
      setPositionMs(startMs);
      if (!again) setDurationMs(0);
      setIsBuffering(true);
      commandLoad(track.youtubeId, startMs / 1000);
      if (!again) beginPlay(track, "room");
    },
    [commandLoad, beginPlay],
  );

  const releaseRoom = React.useCallback((stop = false) => {
    if (!roomRef.current) return;
    roomRef.current = null;
    setIsRoom(false);
    if (!stop) return;
    reportPlay();
    playRef.current = null;
    pendingRef.current = null;
    playerRef.current?.pauseVideo?.();
    setIsPlaying(false);
    setIsBuffering(false);
    setCurrentTrack(null);
    setQueue([]);
    setOrder([]);
  }, [reportPlay]);

  const pause = React.useCallback(() => playerRef.current?.pauseVideo?.(), []);

  // ── public actions ────────────────────────────────────────────────────────
  const play = React.useCallback(
    (track: PlayerTrack, q?: PlayerTrack[]) => {
      if (roomRef.current) {
        const room = roomRef.current;
        roomRef.current = null;
        setIsRoom(false);
        room.onTakeover();
      }
      const base = q && q.length ? q : [track];
      let startIndex = base.findIndex((t) => t.id === track.id);
      let nextQueue = base;
      if (startIndex < 0) {
        // The track wasn't in the supplied list — put it at the front.
        nextQueue = [track, ...base];
        startIndex = 0;
      }

      const nextShuffle = latest.current.shuffle;
      const nextOrder = buildOrder(nextQueue.length, nextShuffle, startIndex);
      const pos = nextShuffle ? 0 : startIndex; // current pinned first when shuffled

      errorStreakRef.current = 0;
      setQueue(nextQueue);
      setOrder(nextOrder);
      setOrderPos(pos);
      // Keep the mirror in sync now so a fast error/end event reads this queue.
      latest.current.queue = nextQueue;
      latest.current.order = nextOrder;
      latest.current.orderPos = pos;

      const track2 = nextQueue[nextOrder[pos]];
      setCurrentTrack(track2);
      setPositionMs(0);
      setDurationMs(0);
      setIsBuffering(true);
      commandLoad(track2.youtubeId);
      beginPlay(track2);
    },
    [commandLoad, beginPlay],
  );

  const togglePlay = React.useCallback(() => {
    if (roomRef.current) return roomRef.current.onToggle();
    const p = playerRef.current;
    if (!p || !latest.current.currentTrack) return;
    // onStateChange is the source of truth for isPlaying; just issue the command.
    if (latest.current.isPlaying) p.pauseVideo();
    else p.playVideo();
  }, []);

  const next = React.useCallback(() => {
    if (roomRef.current) return;
    const { order, orderPos, repeat } = latest.current;
    // Manual skip always moves on, even under repeat-one.
    const eff: Repeat = repeat === "one" ? "all" : repeat;
    advanceTo(nextOrderPos(orderPos, order.length, eff));
  }, [advanceTo]);

  const previous = React.useCallback(() => {
    if (roomRef.current) return;
    const p = playerRef.current;
    const { order, orderPos, repeat } = latest.current;
    // More than 3s in → restart the current track instead of stepping back.
    if (p && p.getCurrentTime() > 3) {
      p.seekTo(0, true);
      return;
    }
    playOrderPos(prevOrderPos(orderPos, order.length, repeat));
  }, [playOrderPos]);

  const seekTo = React.useCallback((ms: number) => {
    const p = playerRef.current;
    if (!p) return;
    const clamped = Math.max(0, ms);
    p.seekTo(clamped / 1000, true);
    setPositionMs(clamped);
  }, []);

  const setVolume = React.useCallback((v: number) => {
    const vol = clamp(Math.round(v), 0, 100);
    setVolumeState(vol);
    const p = playerRef.current;
    if (p && readyRef.current) {
      p.setVolume(vol);
      // Raising the volume implicitly unmutes.
      if (vol > 0 && latest.current.isMuted) {
        p.unMute();
        setIsMuted(false);
      }
    }
  }, []);

  const toggleMute = React.useCallback(() => {
    const nextMuted = !latest.current.isMuted;
    setIsMuted(nextMuted);
    const p = playerRef.current;
    if (p && readyRef.current) {
      if (nextMuted) p.mute();
      else p.unMute();
    }
  }, []);

  const toggleRepeat = React.useCallback(() => {
    setRepeat((r) => nextRepeat(r));
  }, []);

  const toggleShuffle = React.useCallback(() => {
    const nextShuffle = !latest.current.shuffle;
    setShuffle(nextShuffle);
    // Reshape the play order around whatever is playing right now.
    const { queue, order, orderPos } = latest.current;
    const currentQi = order[orderPos] ?? 0;
    const nextOrder = buildOrder(queue.length, nextShuffle, currentQi);
    setOrder(nextOrder);
    setOrderPos(nextShuffle ? 0 : currentQi);
  }, []);

  const expand = React.useCallback((opts?: { video?: boolean }) => {
    setIsExpanded(true);
    if (opts?.video !== undefined) setVideoMode(opts.video);
  }, []);

  const collapse = React.useCallback(() => setIsExpanded(false), []);

  const toggleVideo = React.useCallback(() => setVideoMode((v) => !v), []);

  const toggleAutoRadio = React.useCallback(() => setAutoRadio((v) => !v), []);
  const toggleQueue = React.useCallback(() => setIsQueueOpen((v) => !v), []);

  /** Append fresh (de-duped) tracks to the end of the queue + play order. */
  const appendToQueue = React.useCallback((tracks: PlayerTrack[]) => {
    const { queue, order } = latest.current;
    const existing = new Set(queue.map((t) => t.youtubeId));
    const fresh = tracks.filter(
      (t) => t.youtubeId && !existing.has(t.youtubeId),
    );
    if (fresh.length === 0) return;
    const nextQueue = [...queue, ...fresh];
    const nextOrder = [...order, ...fresh.map((_, k) => queue.length + k)];
    setQueue(nextQueue);
    setOrder(nextOrder);
    latest.current.queue = nextQueue;
    latest.current.order = nextOrder;
  }, []);

  /** Jump straight to a track in the current queue (the Up Next list). */
  const playQueueIndex = React.useCallback(
    (qi: number) => {
      const { queue, order } = latest.current;
      if (qi < 0 || qi >= queue.length) return;
      const pos = order.indexOf(qi);
      if (pos >= 0) playOrderPos(pos);
    },
    [playOrderPos],
  );

  // ── discovery-feed preview mode ────────────────────────────────────────
  const setPreviewing = React.useCallback((v: boolean) => {
    previewingRef.current = v;
    setIsPreviewingState(v);
  }, []);

  /** Snapshot whatever's playing and switch into muted preview mode. */
  const enterPreview = React.useCallback(() => {
    if (previewingRef.current) return;
    const { currentTrack, isPlaying, isMuted } = latest.current;
    previewSnapshotRef.current = currentTrack
      ? {
          track: currentTrack,
          positionMs: playerRef.current?.getCurrentTime()
            ? playerRef.current.getCurrentTime() * 1000
            : 0,
          isPlaying,
          isMuted,
        }
      : null;
    setPreviewing(true);
    // Marks the start of a discover session (see discoverSessionRef's
    // declaration) — deliberately NOT paired with setPreviewing/previewingRef:
    // this flag stays true through a commit and is only cleared by
    // exitPreview, so PlayerStage keeps the video surface visible for the
    // whole time a discover card — previewing or committed — is on screen.
    discoverSessionRef.current = true;
    setIsDiscoverSession(true);
    // Mute the raw player directly — NOT the persisted `isMuted` preference.
    // Preview is forced-muted by design regardless of the user's real mute
    // setting, and that forcing must never leak into `tz.player.prefs`: if
    // the tab is killed/crashes mid-preview (skipping exitPreview/
    // commitPreview below), a persisted `isMuted: true` would silently mute
    // the whole app on next launch with no visible cause. `mute()` is
    // idempotent, so calling it even when already muted is harmless.
    playerRef.current?.mute();
  }, [setPreviewing]);

  /** Muted-load a mix's lead track. Falls through the list on a fatal error. */
  const previewTrack = React.useCallback(
    (tracks: PlayerTrack[]) => {
      if (!previewingRef.current || tracks.length === 0) return;
      previewTracksRef.current = tracks;
      previewTrackIdxRef.current = 0;
      commandLoad(tracks[0].youtubeId);
    },
    [commandLoad],
  );

  /** Unmute and make this mix the real now-playing queue. */
  const commitPreview = React.useCallback(
    (tracks: PlayerTrack[]) => {
      if (tracks.length === 0) return;
      setPreviewing(false);
      previewTracksRef.current = null;
      previewSnapshotRef.current = null;
      setIsMuted(false);
      playerRef.current?.unMute();
      play(tracks[0], tracks);
    },
    [play, setPreviewing],
  );

  /** Leave preview mode, restoring whatever was playing before enterPreview. */
  const exitPreview = React.useCallback(() => {
    // Always clear the discover-session flag when exitPreview is called —
    // its only caller is the discover feed's own unmount cleanup, so this
    // unconditionally marks "the discover session has ended" regardless of
    // whether previewingRef also happens to be true at this exact moment.
    // A commit made just before closing (without swiping again afterward)
    // already flips previewingRef false on its own — see the early return
    // right below — but the discover session, and therefore the stage's
    // visibility, must still end here either way.
    discoverSessionRef.current = false;
    setIsDiscoverSession(false);

    if (!previewingRef.current) return;
    setPreviewing(false);
    previewTracksRef.current = null;
    const snap = previewSnapshotRef.current;
    previewSnapshotRef.current = null;
    const p = playerRef.current;

    if (!snap) {
      // Nothing to restore — leave the raw player paused and synced back to
      // whatever the real (untouched-by-preview) `isMuted` preference already
      // is, rather than forcing it to a hardcoded value.
      p?.pauseVideo();
      if (latest.current.isMuted) p?.mute();
      else p?.unMute();
      return;
    }

    if (snap.isPlaying) {
      // The start position goes straight into commandLoad/loadVideoById —
      // not a follow-up seekTo() — for the same reason as the cueVideoById
      // branch below: loadVideoById is itself async, so a separate seekTo()
      // issued right after it races the load and can get silently dropped,
      // restoring a "was playing" track back at position 0 instead of where
      // it actually was.
      commandLoad(snap.track.youtubeId, snap.positionMs / 1000); // autoplays — matches the restored state
    } else {
      // cueVideoById loads without autoplaying. Going through commandLoad
      // (loadVideoById, which DOES autoplay) and then immediately calling
      // pauseVideo() is a known YouTube IFrame API race — the pause commonly
      // gets swallowed while the video is still cueing, so a paused-before-
      // preview track would resume playing after this restore. Cueing
      // instead sidesteps that race entirely: a cued video is never playing,
      // so there's no redundant pauseVideo() call needed here either.
      //
      // The start position is passed straight into cueVideoById rather than
      // a follow-up seekTo() call — cueVideoById is itself async (it fetches
      // video info before the player is actually seekable), so a separate
      // seekTo() issued right after it hits the exact same kind of race:
      // the seek silently gets dropped and the restored track ends up back
      // at position 0. Passing startSeconds as part of the same command is
      // the API's built-in, race-free way to cue at a position.
      p?.cueVideoById(snap.track.youtubeId, snap.positionMs / 1000);
    }
    // Restore the raw player's mute state directly — the real `isMuted`
    // preference was never touched by preview (see enterPreview), so it's
    // already correct; only the iframe itself needs to be brought back in
    // sync with it.
    if (snap.isMuted) p?.mute();
    else p?.unMute();
    setPositionMs(snap.positionMs);
  }, [commandLoad, setPreviewing]);

  // ── create the single, persistent player once the API is available ────────
  React.useEffect(() => {
    let cancelled = false;
    ensureApi(() => {
      if (cancelled || playerRef.current || !hostRef.current || !window.YT) {
        return;
      }
      playerRef.current = new window.YT.Player(hostRef.current, {
        width: 320,
        height: 180,
        playerVars: {
          playsinline: 1,
          controls: 0,
          rel: 0,
          fs: 0,
          modestbranding: 1,
          iv_load_policy: 3,
        },
        events: {
          onReady: (e) => {
            readyRef.current = true;
            setIsReady(true);
            // Make sure the browser lets the (visually hidden) iframe autoplay.
            try {
              e.target
                .getIframe()
                .setAttribute(
                  "allow",
                  "autoplay; encrypted-media; picture-in-picture",
                );
            } catch {
              /* getIframe unavailable — non-fatal */
            }
            // Apply hydrated audio prefs to the fresh player.
            e.target.setVolume(latest.current.volume);
            // Mute for the user's real preference OR because a preview is
            // already mid-flight and just hasn't had a live player to mute
            // yet: enterPreview()'s mute() call is a no-op/dropped call
            // when playerRef.current was still null (YT script still
            // loading) — without also checking previewingRef here, a
            // preview triggered before the player finished booting would
            // load and autoplay unmuted, at full volume.
            if (latest.current.isMuted || previewingRef.current) {
              e.target.mute();
            }
            const queued = pendingRef.current;
            if (queued) {
              e.target.loadVideoById(queued.youtubeId, queued.startSeconds);
              pendingRef.current = null;
            }
          },
          onStateChange: (e) => {
            const s = e.data;
            if (s === YT_STATE.PLAYING) {
              errorStreakRef.current = 0;
              setIsPlaying(true);
              setIsBuffering(false);
            } else if (s === YT_STATE.BUFFERING) {
              setIsBuffering(true);
            } else if (s === YT_STATE.PAUSED) {
              setIsPlaying(false);
              setIsBuffering(false);
            } else if (s === YT_STATE.CUED) {
              // cueVideoById (used to restore a paused-before-preview track
              // without racing the cue, see exitPreview) fires CUED/
              // UNSTARTED, never PAUSED — without this branch, `isPlaying`
              // would stay stuck at whatever it was during the preview that
              // was just torn down, showing a "pause" control for a track
              // that isn't actually playing.
              setIsPlaying(false);
              setIsBuffering(false);
            } else if (s === YT_STATE.ENDED) {
              if (previewingRef.current) {
                // Loop the muted preview in place — never touch the real queue.
                e.target.seekTo(0, true);
                e.target.playVideo();
                return;
              }
              setIsPlaying(false);
              setIsBuffering(false);
              if (roomRef.current) return roomRef.current.onEnded(false);
              const { repeat, order, orderPos } = latest.current;
              if (repeat === "one") {
                e.target.seekTo(0, true);
                e.target.playVideo();
              } else {
                // repeat 'all' wraps; 'off' stops at the tail.
                advanceTo(nextOrderPos(orderPos, order.length, repeat));
              }
            }
            const d = e.target.getDuration();
            if (d > 0) setDurationMs(d * 1000);
          },
          onError: (e) => {
            if (!YT_FATAL_ERRORS.has(e.data)) return;

            if (previewingRef.current) {
              const tracks = previewTracksRef.current;
              const idx = previewTrackIdxRef.current;
              const failed = tracks?.[idx];
              if (failed) reportUnplayable(failed.youtubeId);
              const nextIdx = idx + 1;
              if (tracks && nextIdx < tracks.length) {
                previewTrackIdxRef.current = nextIdx;
                commandLoad(tracks[nextIdx].youtubeId);
              }
              return;
            }

            const track = latest.current.currentTrack;
            if (!track) return;

            reportUnplayable(track.youtubeId); // silent
            playRef.current = null; // never played, so it isn't a skip
            if (roomRef.current) {
              setIsPlaying(false);
              setIsBuffering(false);
              return roomRef.current.onEnded(true);
            }
            errorStreakRef.current += 1;

            const { order, orderPos, repeat } = latest.current;
            // Stop if the whole queue appears dead (one full pass of errors).
            if (errorStreakRef.current >= Math.max(order.length, 1)) {
              setIsPlaying(false);
              setIsBuffering(false);
              return;
            }
            const eff: Repeat = repeat === "one" ? "all" : repeat;
            advanceTo(nextOrderPos(orderPos, order.length, eff));
          },
        },
      });
    });
    return () => {
      cancelled = true;
    };
    // Stable callbacks only — the player is created exactly once.
  }, [advanceTo, commandLoad]);

  // ── hydrate persisted prefs after mount (avoids SSR hydration mismatch) ────
  React.useEffect(() => {
    const prefs = readPrefs();
    if (!prefs) return;
    // One-time hydration from a browser-only store. Can't be a lazy initializer
    // without risking an SSR/client mismatch once the bar binds these values.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (typeof prefs.volume === "number") {
      setVolumeState(clamp(Math.round(prefs.volume), 0, 100));
    }
    if (typeof prefs.isMuted === "boolean") setIsMuted(prefs.isMuted);
    if (prefs.repeat === "off" || prefs.repeat === "one" || prefs.repeat === "all") {
      setRepeat(prefs.repeat);
    }
    if (typeof prefs.shuffle === "boolean") setShuffle(prefs.shuffle);
    if (typeof prefs.autoRadio === "boolean") setAutoRadio(prefs.autoRadio);
    if (typeof prefs.isQueueOpen === "boolean") setIsQueueOpen(prefs.isQueueOpen);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // ── persist prefs whenever they change ────────────────────────────────────
  React.useEffect(() => {
    writePrefs({ volume, isMuted, repeat, shuffle, autoRadio, isQueueOpen });
  }, [volume, isMuted, repeat, shuffle, autoRadio, isQueueOpen]);

  // ── keep the player's audio in sync with state ────────────────────────────
  React.useEffect(() => {
    const p = playerRef.current;
    if (p && readyRef.current) p.setVolume(volume);
  }, [volume]);

  React.useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (isMuted) p.mute();
    else p.unMute();
  }, [isMuted]);

  // ── record each track to the local "recently played" history ──────────────
  React.useEffect(() => {
    if (currentTrack) recordRecent(currentTrack);
  }, [currentTrack]);

  // ── endless radio: top the queue up before it runs out ────────────────────
  React.useEffect(() => {
    if (!autoRadio || !currentTrack || isRoom) return;
    // Only fetch when we're within two tracks of the end of the play order.
    if (orderPos < order.length - 2) return;
    if (radioFetchingRef.current) return;
    radioFetchingRef.current = true;

    const exclude = latest.current.queue.map((t) => t.youtubeId);
    fetch("/api/radio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exclude, current: currentTrack.youtubeId }),
    })
      .then((res) => res.json())
      .then((data: { tracks?: PlayerTrack[] }) => {
        if (Array.isArray(data.tracks) && data.tracks.length) {
          appendToQueue(data.tracks);
        }
      })
      .catch(() => {
        /* best-effort — radio just won't extend this time */
      })
      .finally(() => {
        radioFetchingRef.current = false;
      });
  }, [autoRadio, currentTrack, orderPos, order.length, appendToQueue, isRoom]);

  // ── poll playback position while playing ──────────────────────────────────
  React.useEffect(() => {
    if (!isPlaying) return;
    let lastTick = performance.now();
    const id = window.setInterval(() => {
      // onStateChange sets `isPlaying` true for preview loads too, so this
      // effect keeps running while previewing. Skip the writes in that case —
      // `positionMs` feeds the context's useMemo deps, so every tick would
      // otherwise produce a new context value and re-render every
      // usePlayer() consumer (every mounted DiscoverCard included) during the
      // exact swipe interaction the discovery feed exists for.
      if (previewingRef.current) return;
      const p = playerRef.current;
      if (!p) return;
      setPositionMs(p.getCurrentTime() * 1000);
      const d = p.getDuration();
      if (d > 0) setDurationMs(d * 1000);
      const heard = playRef.current;
      if (heard) {
        const now = performance.now();
        // Real time, since a background tab runs this only now and then.
        heard.seconds += (now - lastTick) / 1000;
        lastTick = now;
        if (d > 0) heard.length = d;
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const value = React.useMemo<PlayerContextValue>(
    () => ({
      currentTrack,
      queue,
      queueIndex,
      upNext,
      isPlaying,
      isBuffering,
      isReady,
      positionMs,
      durationMs,
      volume,
      isMuted,
      repeat,
      shuffle,
      isExpanded,
      videoMode,
      autoRadio,
      isQueueOpen,
      isRoom,
      playRoom,
      releaseRoom,
      pause,
      play,
      togglePlay,
      next,
      previous,
      seekTo,
      setVolume,
      toggleMute,
      toggleRepeat,
      toggleShuffle,
      playQueueIndex,
      toggleAutoRadio,
      toggleQueue,
      expand,
      collapse,
      toggleVideo,
      isPreviewing,
      isDiscoverSession,
      enterPreview,
      previewTrack,
      commitPreview,
      exitPreview,
    }),
    [
      currentTrack,
      queue,
      queueIndex,
      upNext,
      isPlaying,
      isBuffering,
      isReady,
      positionMs,
      durationMs,
      volume,
      isMuted,
      repeat,
      shuffle,
      isExpanded,
      videoMode,
      autoRadio,
      isQueueOpen,
      isRoom,
      playRoom,
      releaseRoom,
      pause,
      play,
      togglePlay,
      next,
      previous,
      seekTo,
      setVolume,
      toggleMute,
      toggleRepeat,
      toggleShuffle,
      playQueueIndex,
      toggleAutoRadio,
      toggleQueue,
      expand,
      collapse,
      toggleVideo,
      isPreviewing,
      isDiscoverSession,
      enterPreview,
      previewTrack,
      commitPreview,
      exitPreview,
    ],
  );

  return (
    <PlayerContext.Provider value={value}>
      {children}
      {/*
        The one and only player. Its host iframe stays in the DOM for the app's
        whole lifetime (YouTube ToS + uninterrupted audio across navigation). The
        stage keeps it visually hidden while collapsed and resizes THE SAME iframe
        to fullscreen for video mode — never a second player.
      */}
      <PlayerStage hostRef={hostRef} stageRootRef={stageRootRef} />
    </PlayerContext.Provider>
  );
}
