"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUp, Flag, Loader2, Music, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { commentAction, deleteCommentAction, reportAction } from "@/app/dashboard/people/actions";
import type { Comment, Song } from "@/lib/social/types";
import { cn, formatRelativeTime } from "@/lib/utils";
import { Avatar } from "./avatar";
import { SongButton } from "./buttons";
import { SongLine, SongPicker } from "./song-picker";

export function Comments({ postId, onCount, scroll }: { postId: string; onCount: (n: number) => void; scroll?: boolean }) {
  const [list, setList] = React.useState<Comment[] | null>(null);
  const [text, setText] = React.useState("");
  const [song, setSong] = React.useState<Song | null>(null);
  const [picking, setPicking] = React.useState(false);
  const [busy, start] = React.useTransition();
  const end = React.useRef<HTMLLIElement>(null);

  React.useEffect(() => {
    void fetch(`/api/social/comments?post=${postId}`).then((r) => r.json()).then((d: { comments?: Comment[] }) => setList(d.comments ?? []), () => setList([]));
  }, [postId]);

  const set = (next: Comment[]) => { setList(next); onCount(next.length); };

  function send() {
    if ((!text.trim() && !song) || busy) return;
    start(async () => {
      const res = await commentAction(postId, text, song).catch(() => null);
      if (!res?.comment) return void toast.error(res?.error ?? "That didn’t post. Please try again.");
      set([...(list ?? []), res.comment]);
      setText("");
      setSong(null);
      requestAnimationFrame(() => end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    });
  }
  async function remove(c: Comment) {
    const res = await (c.mine ? deleteCommentAction(c.id) : reportAction("comment", c.id)).catch(() => null);
    if (!res?.ok) return void toast.error("That didn’t work. Please try again.");
    if (!c.mine) toast.success("Thanks, we’ve got your report.");
    set((list ?? []).filter((x) => x.id !== c.id));
  }

  return (
    <div className={cn("flex min-h-0 flex-col", scroll && "flex-1")}>
      <ul className={cn("space-y-4", scroll && "-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1")}>
        {list === null && <li><Loader2 className="mx-auto my-8 size-5 animate-spin text-muted-foreground" /></li>}
        {list?.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">No comments yet. Say something, or answer with a song.</li>}
        {list?.map((c) => (
          <li key={c.id} className="group flex gap-3 text-sm">
            <Avatar person={c.by} link className="size-9" />
            <div className="min-w-0 flex-1">
              <p className="break-words"><Link href={`/dashboard/people/${c.by.handle}`} prefetch={false} className="mr-1.5 font-semibold hover:underline">{c.by.name}</Link>{c.body}</p>
              {c.track && <div className="mt-1.5 rounded-xl bg-foreground/6"><SongLine menu song={c.track}><SongButton song={c.track} className="size-9 shadow-none" /></SongLine></div>}
              <p className="mt-0.5 text-xs text-muted-foreground" suppressHydrationWarning>{formatRelativeTime(c.at)}</p>
            </div>
            <button type="button" onClick={() => void remove(c)} aria-label={c.mine ? "Delete your comment" : `Report ${c.by.name}’s comment`} className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/8 hover:text-foreground">{c.mine ? <Trash2 className="size-4" /> : <Flag className="size-3.5" />}</button>
          </li>
        ))}
        <li ref={end} />
      </ul>
      <div className="pt-3">
        {song && <div className="mb-2 rounded-xl bg-foreground/6"><SongLine song={song}><button type="button" aria-label="Remove song" onClick={() => setSong(null)} className="grid size-8 place-items-center rounded-full hover:bg-foreground/10"><X className="size-4" /></button></SongLine></div>}
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <button type="button" onClick={() => setPicking(true)} aria-label="Answer with a song" className="grid size-11 shrink-0 place-items-center rounded-full bg-foreground/8 hover:bg-foreground/15"><Music className="size-5" /></button>
          <input id="say" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Add a comment" aria-label="Add a comment" className="h-11 min-w-0 flex-1 rounded-full bg-foreground/8 px-4 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground sm:text-sm" />
          <button type="submit" disabled={busy || (!text.trim() && !song)} aria-label="Post comment" className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-strong text-white transition disabled:opacity-35">{busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowUp className="size-5" strokeWidth={2.5} />}</button>
        </form>
      </div>
      {picking && <SongPicker title="Answer with a song" onClose={() => setPicking(false)} onPick={(s) => { setSong(s); setPicking(false); }} />}
    </div>
  );
}
