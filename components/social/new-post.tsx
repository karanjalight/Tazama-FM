"use client";

import * as React from "react";
import { Loader2, Music, Plus, Swords, UserRound } from "lucide-react";
import { toast } from "sonner";

import { postAction } from "@/app/dashboard/people/actions";
import { Cover } from "@/components/cover";
import type { Post, Song } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { SOLID } from "./pills";
import { CharacterArt } from "./character-art";
import { useMe } from "./me";
import { Pane } from "./pane";
import { SongPicker } from "./song-picker";

const KINDS = [
  { kind: "track", label: "Song", icon: Music },
  { kind: "battle", label: "Battle", icon: Swords },
  { kind: "character", label: "My character", icon: UserRound },
] as const;
const HINT = { track: "Why this one?", battle: "Set the scene. Which one wins?", character: "Say something about your sound" };

export function NewPost({ kind: first = "track", onClose, onPosted }: { kind?: Post["kind"]; onClose: () => void; onPosted: (post: Post) => void }) {
  const me = useMe();
  const [kind, setKind] = React.useState<Post["kind"]>(first);
  const [songs, setSongs] = React.useState<(Song | null)[]>([null, null]);
  const [caption, setCaption] = React.useState("");
  const [picking, setPicking] = React.useState<number | null>(null);
  const [busy, start] = React.useTransition();
  const slots = { track: [0], battle: [0, 1], character: [] }[kind];
  const ready = slots.every((i) => songs[i]);

  return (
    <Pane title="New post" onClose={onClose}>
      <div role="tablist" aria-label="Kind of post" className="grid grid-cols-3 gap-1 rounded-full bg-foreground/8 p-1">
        {KINDS.map(({ kind: k, label, icon: Icon }) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={cn("flex h-9 items-center justify-center gap-1.5 rounded-full text-sm font-semibold", kind === k ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}><Icon className="size-4" />{label}</button>
        ))}
      </div>
      <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
        {kind === "character" ? (
          <div className="flex items-center gap-4">
            <CharacterArt look={me.character.look} dancing className="size-28 rounded-2xl" />
            <div><p className="text-lg leading-tight font-bold">{me.character.title}</p><p className="text-sm text-muted-foreground">Level {me.level}</p></div>
          </div>
        ) : (
          <div className={cn("grid gap-3", kind === "battle" && "grid-cols-2")}>
            {slots.map((i) => {
              const song = songs[i];
              return (
                <button key={i} type="button" onClick={() => setPicking(i)} className={cn("group text-left", kind === "track" && song && "flex items-center gap-4")}>
                  {song ? (
                    <>
                      <Cover title={song.title} src={song.thumbnailUrl} sizes="220px" className={kind === "track" ? "size-28 shrink-0" : ""} />
                      <span className={cn("block min-w-0", kind === "battle" && "mt-2")}><span className="line-clamp-2 text-sm font-semibold">{song.title}</span><span className="block truncate text-xs text-muted-foreground">{song.artist}</span><span className="mt-1 block text-xs font-semibold underline underline-offset-2">Change</span></span>
                    </>
                  ) : (
                    <span className={cn("grid place-items-center rounded-xl border-2 border-dashed border-foreground/20 text-sm font-semibold text-muted-foreground transition-colors group-hover:border-foreground/50 group-hover:text-foreground", kind === "battle" ? "aspect-square" : "h-28")}><span className="flex flex-col items-center gap-1"><Plus className="size-6" />{kind === "battle" ? `Song ${i + 1}` : "Pick a song"}</span></span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        <textarea value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={500} rows={3} placeholder={HINT[kind]} aria-label="Caption" className="mt-4 w-full resize-none rounded-xl bg-foreground/8 p-3 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset sm:text-sm" />
      </div>
      <button
        type="button"
        disabled={!ready || busy}
        className={cn(SOLID, "mt-3 h-11")}
        onClick={() => start(async () => {
          const res = await postAction({ kind, caption, tracks: slots.map((i) => songs[i]) }).catch(() => null);
          if (!res?.post) return void toast.error(res?.error ?? "That didn’t post. Please try again.");
          onPosted(res.post);
          onClose();
        })}
      >
        {busy && <Loader2 className="size-4 animate-spin" />}Post
      </button>
      {picking !== null && <SongPicker onClose={() => setPicking(null)} onPick={(s) => { setSongs(songs.map((x, i) => (i === picking ? s : x))); setPicking(null); }} />}
    </Pane>
  );
}
