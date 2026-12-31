"use client";

/**
 * What a passenger sees after scanning the code in a vehicle: the song that's
 * playing, the songs passengers suggested, and recommendations to suggest from.
 * The phone never plays or follows the music itself, and there is nothing to
 * fill in first.
 */
import * as React from "react";
import { Check, Heart, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";

import {
  fetchRecommendations,
  removeRequest,
  requestSong,
  setRideGenres,
  toggleRequestLike,
} from "@/app/pair/actions";
import { Equalizer } from "@/components/brand/equalizer";
import { Cover } from "@/components/cover";
import { pairPlace } from "@/lib/pair/place";
import { usePairLive } from "@/lib/pair/use-pair-live";
import { useTrackSearch } from "@/lib/rooms/use-track-search";
import { MAX_PASSENGER_GENRES } from "@/lib/transport/shared-playlist";
import { cn } from "@/lib/utils";
import type { PairDevice, PairNowPlaying, PairRequest, PairState } from "@/lib/pair/types";
import type { RoomTrack } from "@/lib/rooms/types";

const ignorePlayback = () => {};

export function PassengerExperience({
  device,
  roomId,
  initialState,
  genres,
}: {
  device: PairDevice;
  roomId: string;
  initialState: PairState;
  genres: { value: string; label: string }[];
}) {
  const { state, refresh } = usePairLive({
    deviceSlug: device.slug,
    deviceId: device.id,
    roomId,
    initialState,
    enabled: true,
    onPlayback: ignorePlayback,
  });
  const { title, place } = pairPlace(device);

  const [requests, setRequests] = React.useState(state.requests);
  // Server state wins whenever it lands; optimistic edits only bridge the gap.
  const [syncedRequests, setSyncedRequests] = React.useState(state.requests);
  if (syncedRequests !== state.requests) {
    setSyncedRequests(state.requests);
    setRequests(state.requests);
  }

  const [adding, setAdding] = React.useState<string | null>(null);
  const nowPlayingId = state.nowPlaying.track?.youtubeId;
  const queuedIds = new Set(requests.map((r) => r.track.youtubeId));

  async function onSuggest(track: RoomTrack) {
    setAdding(track.youtubeId);
    const result = await requestSong(device.slug, track);
    setAdding(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Suggested. It plays after the songs ahead of it.");
    refresh();
  }

  async function onRemove(item: PairRequest) {
    setRequests((list) => list.filter((r) => r.id !== item.id));
    const result = await removeRequest(item.id);
    if (!result.ok) toast.error(result.error);
    refresh();
  }

  async function onLike(item: PairRequest) {
    setRequests((list) =>
      list.map((r) => (r.id === item.id ? { ...r, likedByMe: !r.likedByMe, likeCount: r.likeCount + (r.likedByMe ? -1 : 1) } : r)),
    );
    const result = await toggleRequestLike(item.id);
    if (!result.ok) toast.error(result.error);
    refresh();
  }

  return (
    <div className="min-h-svh bg-background text-foreground">
      <NowPlaying title={title} place={place} nowPlaying={state.nowPlaying} screenOnline={state.screenOnline} />

      <main className="mx-auto max-w-lg space-y-9 px-5 pt-7 pb-28">

        <section aria-labelledby="suggested-heading">
          <h2 id="suggested-heading" className="text-lg font-semibold tracking-tight">
            Suggested by passengers
          </h2>
          {requests.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">Nothing yet. Tap + on a song below.</p>
          ) : (
            <ol className="mt-2">
              {requests.map((item, index) => (
                <SongRow
                  key={item.id}
                  rank={index + 1}
                  track={item.track}
                  detail={index === 0 ? "Plays next" : item.mine ? "Your pick" : (item.track.artist ?? "")}
                >
                  <button
                    type="button"
                    aria-label={`Like ${item.track.title}`}
                    aria-pressed={item.likedByMe}
                    onClick={() => onLike(item)}
                    className={cn(
                      "flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 text-sm",
                      item.likedByMe ? "text-brand" : "text-muted-foreground",
                    )}
                  >
                    <Heart className={cn("size-5", item.likedByMe && "fill-current")} />
                    {item.likeCount > 0 && <span className="font-mono tabular-nums">{item.likeCount}</span>}
                  </button>
                  {item.mine && (
                    <button
                      type="button"
                      aria-label={`Remove ${item.track.title}`}
                      onClick={() => onRemove(item)}
                      className="-mr-3 grid size-11 shrink-0 place-items-center text-muted-foreground"
                    >
                      <X className="size-5" />
                    </button>
                  )}
                </SongRow>
              ))}
            </ol>
          )}
        </section>

        <Recommended
          deviceSlug={device.slug}
          genres={state.myGenres ? genres : []}
          savedPicks={state.myGenres ?? []}
          renderSuggest={(track, className) => {
            const taken = queuedIds.has(track.youtubeId) || track.youtubeId === nowPlayingId;
            return (
              <button
                type="button"
                disabled={taken || adding !== null}
                aria-label={taken ? `${track.title} is already suggested` : `Suggest ${track.title}`}
                onClick={() => onSuggest(track)}
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-full transition-colors",
                  taken ? "bg-muted text-muted-foreground" : "bg-brand text-white active:bg-foreground active:text-background",
                  adding === track.youtubeId && "opacity-50",
                  className,
                )}
              >
                {taken ? <Check className="size-5" /> : <Plus className="size-5" />}
              </button>
            );
          }}
        />
      </main>
    </div>
  );
}

/** The playing song over its own blurred artwork, and a bar that keeps it in
 * view once that has scrolled away. Shows the song only: no player controls. */
function NowPlaying({
  title,
  place,
  nowPlaying,
  screenOnline,
}: {
  title: string;
  place: string;
  nowPlaying: PairNowPlaying;
  screenOnline: boolean;
}) {
  const { track, requestedByName } = nowPlaying;
  const heroRef = React.useRef<HTMLElement>(null);
  const [scrolledPast, setScrolledPast] = React.useState(false);
  React.useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => setScrolledPast(!entry.isIntersecting));
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  const songTitle = track?.title || "Untitled";
  const cover = track?.thumbnailUrl ?? undefined;
  return (
    <>
      <header ref={heroRef} className="relative overflow-hidden rounded-b-[2rem] bg-black text-white">
        {track && (
          <div aria-hidden className="absolute inset-0">
            <Cover src={cover} title={songTitle} sizes="100vw" className="aspect-auto size-full scale-125 rounded-none blur-3xl" />
            <div className="absolute inset-0 bg-black/60" />
          </div>
        )}
        <div className="relative mx-auto max-w-lg px-5 pt-5 pb-7">
          <h1 className="truncate text-base font-semibold">{title}</h1>
          {place && <p className="truncate text-sm text-white/75">{place}</p>}

          <section aria-label="Now playing" className="mt-6 text-center">
            {track ? (
              <>
                <Cover
                  src={cover}
                  title={songTitle}
                  sizes="256px"
                  priority
                  className="mx-auto w-[62%] max-w-64 rounded-2xl shadow-2xl"
                />
                <p className="mt-5 flex items-center justify-center gap-2 text-sm font-medium text-white/85">
                  {screenOnline && <Equalizer bars={4} className="h-3.5" />}
                  {screenOnline ? "Now playing" : "Last played. The screen is offline."}
                </p>
                <p className="mt-1 line-clamp-2 text-2xl leading-tight font-semibold tracking-tight text-balance">{songTitle}</p>
                <p className="mt-1 truncate text-white/75">
                  {[track.artist, requestedByName && `suggested by ${requestedByName}`].filter(Boolean).join(", ")}
                </p>
              </>
            ) : (
              <div className="py-10">
                <p className="text-2xl font-semibold tracking-tight">Nothing is playing yet</p>
                <p className="mt-1 text-white/75">
                  {screenOnline ? "Suggest a song to start things off." : "The screen is offline. Suggestions play once it’s back."}
                </p>
              </div>
            )}
          </section>
        </div>
      </header>

      {track && scrolledPast && (
        <div aria-hidden className="fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto flex max-w-lg items-center gap-3 rounded-2xl bg-neutral-900 p-2 pr-4 text-white shadow-2xl">
            <Cover src={cover} title={songTitle} sizes="44px" className="size-11 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{songTitle}</p>
              <p className="truncate text-xs text-white/70">{track.artist}</p>
            </div>
            {screenOnline && <Equalizer bars={4} className="h-4 shrink-0" />}
          </div>
        </div>
      )}
    </>
  );
}

/** Songs to suggest: a search box, genres to steer by, and picks to tap. */
function Recommended({
  deviceSlug,
  genres,
  savedPicks,
  renderSuggest,
}: {
  deviceSlug: string;
  /** Empty when passengers don't steer the music right now. */
  genres: { value: string; label: string }[];
  savedPicks: string[];
  renderSuggest: (track: RoomTrack, className?: string) => React.ReactNode;
}) {
  const search = useTrackSearch();
  const [picks, setPicks] = React.useState(savedPicks);
  const [songs, setSongs] = React.useState<RoomTrack[] | null>(null);
  const [saving, startSaving] = React.useTransition();

  const load = React.useCallback(async () => {
    setSongs(await fetchRecommendations(deviceSlug).catch(() => []));
  }, [deviceSlug]);
  React.useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  function toggleGenre(value: string) {
    const previous = picks;
    const next = picks.includes(value) ? picks.filter((g) => g !== value) : [...picks, value];
    setPicks(next);
    startSaving(async () => {
      const result = await setRideGenres(deviceSlug, next);
      if (!result.ok) {
        setPicks(previous);
        toast.error(result.error);
        return;
      }
      await load();
    });
  }

  const isSearch = search.query.trim().length >= 2;
  const shown = isSearch ? search.results : songs;
  const loading = shown === null || search.searching;

  return (
    <section aria-labelledby="recommended-heading">
      <h2 id="recommended-heading" className="text-lg font-semibold tracking-tight">
        Recommended
      </h2>

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={search.query}
          onChange={(e) => search.setQuery(e.target.value)}
          placeholder="Search for a song"
          aria-label="Search for a song to suggest"
          className="h-12 w-full rounded-full bg-muted pr-4 pl-12 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40"
        />
      </div>

      {genres.length > 0 && !isSearch && (
        <>
          <div role="group" aria-label="Genres" className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 py-1">
            {genres.map((g) => {
              const selected = picks.includes(g.value);
              return (
                <button
                  key={g.value}
                  type="button"
                  aria-pressed={selected}
                  disabled={saving || (!selected && picks.length >= MAX_PASSENGER_GENRES)}
                  onClick={() => toggleGenre(g.value)}
                  className={cn(
                    "h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-50",
                    selected ? "border-foreground bg-foreground text-background" : "border-input",
                  )}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Pick up to {MAX_PASSENGER_GENRES} genres. They also shape what the vehicle plays next.
          </p>
        </>
      )}

      {loading ? (
        <div className="mt-4 grid grid-cols-2 gap-4" role="status" aria-label="Loading songs">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="aspect-square animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {isSearch ? "No songs found. Try another search." : "No recommendations right now. Search for a song instead."}
        </p>
      ) : isSearch ? (
        <ul className="mt-2">
          {shown.map((track) => (
            <SongRow key={track.youtubeId} track={track} detail={track.artist ?? ""}>
              {renderSuggest(track)}
            </SongRow>
          ))}
        </ul>
      ) : (
        <ul
          className={cn(
            "no-scrollbar -mx-5 mt-4 grid snap-x scroll-px-5 auto-cols-[40%] grid-flow-col grid-rows-2 gap-x-3.5 gap-y-5 overflow-x-auto px-5 transition-opacity",
            saving && "opacity-50",
          )}
        >
          {shown.map((track) => (
            <li key={track.youtubeId} className="min-w-0 snap-start">
              <div className="relative">
                <Cover title={track.title} src={track.thumbnailUrl ?? undefined} sizes="200px" className="w-full rounded-2xl" />
                {renderSuggest(track, "absolute right-2 bottom-2 shadow-lg")}
              </div>
              <p className="mt-2 truncate font-medium">{track.title || "Untitled"}</p>
              <p className="truncate text-sm text-muted-foreground">{track.artist}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SongRow({
  rank,
  track,
  detail,
  children,
}: {
  rank?: number;
  track: RoomTrack;
  detail: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 py-2">
      {rank && <span className="w-5 shrink-0 text-center font-mono text-sm text-muted-foreground tabular-nums">{rank}</span>}
      <Cover title={track.title} src={track.thumbnailUrl ?? undefined} sizes="56px" className="size-14 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{track.title || "Untitled"}</p>
        <p className="truncate text-sm text-muted-foreground">{detail}</p>
      </div>
      {children}
    </li>
  );
}
