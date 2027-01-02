"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import { EllipsisVertical, Heart, Radio, ThumbsDown } from "lucide-react";
import { toast } from "sonner";

import { LikeButton } from "@/components/likes/like-button";
import { useLikes } from "@/components/likes/likes-provider";
import { useLiveIfAny } from "@/components/live-room/live-provider";
import { usePlayer } from "@/components/player/player-provider";
import { likeThumb, type LikeInput } from "@/lib/likes/types";
import { cn } from "@/lib/utils";

/** Any song in the app. */
export interface MenuSong {
  youtubeId: string;
  title: string;
  artist?: string | null;
  thumbnailUrl?: string | null;
}
/** Something only this list can do, such as removing the song from it. */
export interface MenuExtra {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

const ITEM = "flex min-h-11 cursor-default items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium outline-none select-none data-disabled:text-muted-foreground data-highlighted:bg-muted sm:min-h-9";

/**
 * The three dots at the end of every song: suggest it to the room you're in,
 * like it or dislike it. Lists can hold hundreds of songs, so a closed one is
 * only a button; everything else starts with the first tap.
 */
export function SongMenu({ song, tone = "default", className, extra, onOpen }: { song: MenuSong; tone?: "default" | "onDark"; className?: string; extra?: MenuExtra; onOpen?: (open: boolean) => void }) {
  const button = React.useRef<HTMLButtonElement>(null);
  const [open, setOpen] = React.useState(false);
  const show = (on: boolean) => { setOpen(on); onOpen?.(on); };
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More for ${song.title}`}
        onClick={(e) => { e.stopPropagation(); show(true); }}
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full transition-colors",
          tone === "onDark" ? "text-white/85 hover:bg-white/15 hover:text-white aria-expanded:bg-white/15" : "text-muted-foreground hover:bg-foreground/8 hover:text-foreground aria-expanded:bg-foreground/8 aria-expanded:text-foreground",
          className,
        )}
      >
        <EllipsisVertical className="size-5" />
      </button>
      {open && <Opened song={song} extra={extra} anchor={button} onClose={() => show(false)} />}
    </>
  );
}

function Opened({ song, extra, anchor, onClose }: { song: MenuSong; extra?: MenuExtra; anchor: React.RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const { isLiked, isDisliked, mark, enabled } = useLikes();
  const { currentTrack, isPlaying, isRoom, next } = usePlayer();
  const id = song.youtubeId;
  const track: LikeInput = { videoId: id, title: song.title, artist: song.artist ?? null, thumbnailUrl: song.thumbnailUrl ?? null };
  const liked = isLiked(id);
  const disliked = isDisliked(id);

  function dislike() {
    const before = liked ? "like" : null;
    mark(track, "dislike");
    // Your own music moves on. A room's song is everyone's, so that plays out.
    if (!isRoom && isPlaying && currentTrack?.youtubeId === id) next();
    toast(`We won’t pick “${song.title}” for you again.`, { action: { label: "Undo", onClick: () => mark(track, before) } });
  }

  return (
    <Menu.Root open onOpenChange={(o) => { if (!o) onClose(); }}>
      {/* A full-screen video only shows what's inside it. */}
      <Menu.Portal container={typeof document === "undefined" ? undefined : (document.fullscreenElement as HTMLElement | null) ?? undefined}>
        <Menu.Positioner anchor={anchor} align="end" sideOffset={4} collisionPadding={8} className="z-[70]">
          <Menu.Popup
            finalFocus={anchor}
            // Portals still bubble to whatever holds the row: a post that likes on double tap, a message that opens.
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="w-64 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lift outline-none"
          >
            <div className="mb-1 border-b border-border px-3 pt-1 pb-2">
              <p className="truncate text-sm font-semibold">{song.title}</p>
              {song.artist && <p className="truncate text-xs text-muted-foreground">{song.artist}</p>}
            </div>
            <Suggest song={song} />
            {enabled && (
              <>
                <Menu.Item className={ITEM} onClick={() => mark(track, liked ? null : "like")}><Heart className={cn("size-4.5 shrink-0", liked && "fill-brand text-brand")} />{liked ? "Remove like" : "Like"}</Menu.Item>
                <Menu.Item className={ITEM} onClick={() => (disliked ? mark(track, null) : dislike())}><ThumbsDown className={cn("size-4.5 shrink-0", disliked && "fill-current")} />{disliked ? "Remove dislike" : "Dislike"}</Menu.Item>
              </>
            )}
            {extra && <Menu.Item className={ITEM} onClick={extra.onSelect}><extra.icon className="size-4.5 shrink-0" />{extra.label}</Menu.Item>}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** You can only suggest to a room you've joined; without one, this is the way to find one. */
function Suggest({ song }: { song: MenuSong }) {
  const value = useLiveIfAny();
  const router = useRouter();
  if (!value) return null;
  const live = value.live?.status === "in" ? value.live : null;
  if (!live) {
    return (
      <Menu.Item className={ITEM} onClick={() => router.push("/dashboard/live")}>
        <Radio className="size-4.5 shrink-0" />
        <span>Suggest to a room<span className="block text-xs font-normal text-muted-foreground">Join one first</span></span>
      </Menu.Item>
    );
  }
  const on = live.playback.track?.youtubeId === song.youtubeId;
  const asked = live.queue.find((q) => q.track.youtubeId === song.youtubeId);
  const done = on ? "Playing there now" : asked?.mine ? "Already lined up" : null;
  return (
    <Menu.Item disabled={!!done} className={ITEM} onClick={() => void value.request({ youtubeId: song.youtubeId, title: song.title, artist: song.artist ?? null, thumbnailUrl: song.thumbnailUrl ?? likeThumb(song.youtubeId) })}>
      <Radio className={cn("size-4.5 shrink-0", !done && "text-brand")} />
      <span className="min-w-0"><span className="block">{asked && !done ? "Vote for it in the room" : "Suggest to the room"}</span><span className="block truncate text-xs font-normal text-muted-foreground">{done ?? live.room.name}</span></span>
    </Menu.Item>
  );
}

/** The end of a song's row: a heart, then the dots. On touch screens the heart only shows once it's liked, as it's in the menu too. */
export function SongActions({ song, tone, extra }: { song: MenuSong; tone?: "default" | "onDark"; extra?: MenuExtra }) {
  return (
    <span className="flex shrink-0 items-center">
      <LikeButton
        tone={tone}
        track={{ videoId: song.youtubeId, title: song.title, artist: song.artist ?? null, thumbnailUrl: song.thumbnailUrl ?? null }}
        className="opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 aria-pressed:opacity-100 [@media(hover:none)]:not-aria-pressed:hidden"
      />
      <SongMenu song={song} tone={tone} extra={extra} />
    </span>
  );
}
