"use client";

import * as React from "react";
import Link from "next/link";
import { Menu } from "@base-ui/react/menu";
import { Check, Ellipsis, Flag, Heart, Link2, MessageCircle, Plus, Send, Swords, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deletePostAction, likePostAction, reportAction, sharePostAction, voteAction } from "@/app/dashboard/people/actions";
import { Equalizer } from "@/components/brand/equalizer";
import { Cover } from "@/components/cover";
import { SongMenu } from "@/components/likes/song-menu";
import { useLikes } from "@/components/likes/likes-provider";
import type { Person, Post, Song } from "@/lib/social/types";
import { cn, formatCompactCount, formatRelativeTime } from "@/lib/utils";
import { Avatar } from "./avatar";
import { SongButton, useSong } from "./buttons";
import { SOLID } from "./pills";
import { CharacterArt, TONES } from "./character-art";
import { Comments } from "./comments";
import { Pane } from "./pane";
import { PeoplePicker } from "./people-picker";
import { Traits } from "./traits";

const ITEM = "flex cursor-default items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none select-none data-highlighted:bg-muted";

export function PostCard({ post, queue, full, onGone }: { post: Post; queue?: Song[]; full?: boolean; onGone?: () => void }) {
  const [like, setLike] = React.useState({ on: post.liked, n: post.likes });
  const [comments, setComments] = React.useState(post.comments);
  const [heart, setHeart] = React.useState(0);
  const [pane, setPane] = React.useState<"comments" | "share" | null>(null);

  async function setLiked(on: boolean) {
    if (on === like.on) return;
    const before = like;
    setLike({ on, n: like.n + (on ? 1 : -1) });
    if (!(await likePostAction(post.id, on).catch(() => null))?.ok) { setLike(before); toast.error("That like didn’t save. Please try again."); }
  }
  const love = () => { setHeart((h) => h + 1); void setLiked(true); };

  async function run(action: Promise<{ ok: boolean }>, done: string, gone: boolean) {
    if (!(await action.catch(() => null))?.ok) return void toast.error("That didn’t work. Please try again.");
    toast.success(done);
    if (gone) onGone?.();
  }

  return (
    <article className={cn("flex min-w-0 flex-col border-b border-border pb-5 sm:overflow-hidden sm:rounded-2xl sm:border sm:bg-card sm:pb-4", full && "@3xl:grid @3xl:grid-cols-2 @3xl:grid-rows-[auto_auto_auto_1fr] @3xl:pb-0")}>
      <header className="flex items-center gap-3 py-3 sm:px-4">
        {post.by ? <Avatar person={post.by} link className="size-11" /> : <span className="grid size-11 place-items-center rounded-full bg-brand-strong"><Swords className="size-5 text-white" /></span>}
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate font-semibold">{post.by ? <Link href={`/dashboard/people/${post.by.handle}`} prefetch={false} className="hover:underline">{post.by.name}</Link> : "Today’s battle"}</p>
          <p className="truncate text-xs text-muted-foreground">
            {post.by ? post.by.character.title : "A new one every day, from Tazama"}
            {post.by && <>{" · "}<time dateTime={post.at} suppressHydrationWarning>{formatRelativeTime(post.at)}</time></>}
          </p>
        </div>
        <Menu.Root>
          <Menu.Trigger aria-label="More" className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-foreground/8 hover:text-foreground"><Ellipsis className="size-5" /></Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner align="end" sideOffset={4} className="z-50">
              <Menu.Popup className="min-w-48 rounded-xl border border-border bg-popover p-1.5 shadow-lift outline-none">
                <Menu.Item className={ITEM} onClick={() => void navigator.clipboard.writeText(`${location.origin}/dashboard/people/post/${post.id}`).then(() => toast.success("Link copied."), () => toast.error("Copying isn’t allowed here."))}><Link2 className="size-4" />Copy link</Menu.Item>
                {post.mine && <Menu.Item className={cn(ITEM, "text-brand")} onClick={() => void run(deletePostAction(post.id), "Post deleted.", true)}><Trash2 className="size-4" />Delete post</Menu.Item>}
                {post.by && !post.mine && <Menu.Item className={cn(ITEM, "text-brand")} onClick={() => void run(reportAction("post", post.id), "Thanks, we’ve got your report.", true)}><Flag className="size-4" />Report post</Menu.Item>}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </header>

      <div className={cn("relative -mx-4 grid grow touch-manipulation overflow-hidden bg-black select-none sm:mx-0", full && "@3xl:col-start-1 @3xl:row-[1/-1]")} onDoubleClick={love}>
        {post.kind === "track" && <TrackBody song={post.tracks[0]} queue={queue} />}
        {post.kind === "battle" && <Battle post={post} />}
        {post.kind === "character" && post.card && <CharacterBody card={post.card} />}
        {heart > 0 && <Heart key={heart} aria-hidden="true" className="animate-heart pointer-events-none absolute inset-0 m-auto size-28 fill-brand text-brand drop-shadow-2xl" />}
      </div>

      <div className="flex items-center gap-1 pt-2 sm:px-2.5">
        <Act label={like.on ? "Unlike" : "Like"} pressed={like.on} n={like.n} onClick={() => void setLiked(!like.on)}><Heart className={cn("size-6 transition-transform active:scale-75", like.on && "fill-brand text-brand")} /></Act>
        <Act label="Comments" n={comments} onClick={() => (full ? document.getElementById("say")?.focus() : setPane("comments"))}><MessageCircle className="size-6 -scale-x-100" /></Act>
        <Act label="Send to someone" onClick={() => setPane("share")}><Send className="size-5.5" /></Act>
        {post.kind === "track" && <span className="ml-auto"><SaveSong song={post.tracks[0]} /></span>}
      </div>
      <div className="space-y-1 px-1 pt-0.5 text-sm sm:px-4">
        {post.likedBy && !post.mine && <p className="text-muted-foreground">Liked by <b className="font-semibold text-foreground">{post.likedBy}</b>{like.n > 1 && ` and ${formatCompactCount(like.n - 1)} more`}</p>}
        {post.caption && <p className="break-words whitespace-pre-line"><b className="mr-1.5 font-semibold">{post.by?.name.split(" ")[0]}</b>{post.caption}</p>}
        {!full && comments > 0 && <button type="button" onClick={() => setPane("comments")} className="text-muted-foreground hover:text-foreground">{comments === 1 ? "View 1 comment" : `View all ${comments} comments`}</button>}
      </div>
      {full && <div className="mt-3 border-t border-border px-1 pt-4 sm:px-4 @3xl:pb-4"><Comments postId={post.id} onCount={setComments} /></div>}

      {pane === "comments" && <Pane title="Comments" className="h-[80svh] sm:h-[70svh] sm:max-w-lg" onClose={() => setPane(null)}><Comments postId={post.id} onCount={setComments} scroll /></Pane>}
      {pane === "share" && <SharePane postId={post.id} onClose={() => setPane(null)} />}
    </article>
  );
}

function Act({ label, n, pressed, onClick, children }: { label: string; n?: number; pressed?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick} className="flex h-10 items-center gap-1.5 rounded-full px-1.5 text-sm font-semibold tabular-nums hover:bg-foreground/8">{children}{Boolean(n) && formatCompactCount(n!)}</button>;
}

function SaveSong({ song }: { song: Song }) {
  const { isLiked, toggle } = useLikes();
  const on = isLiked(song.youtubeId);
  return (
    <button type="button" aria-pressed={on} onClick={() => toggle({ videoId: song.youtubeId, title: song.title, artist: song.artist, thumbnailUrl: song.thumbnailUrl })} className={cn("flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition", on ? "text-green-700 dark:text-play" : "bg-foreground/8 hover:bg-foreground/15")}>
      {on ? <Check className="size-4" strokeWidth={3} /> : <Plus className="size-4" />}{on ? "In Liked Songs" : "Save song"}
    </button>
  );
}

function TrackBody({ song, queue }: { song: Song; queue?: Song[] }) {
  const { playing } = useSong(song);
  return (
    <div className="relative isolate flex aspect-square w-full flex-col items-center justify-center gap-[6%] self-center overflow-hidden bg-black p-[8%] text-white">
      <div aria-hidden="true" className="absolute inset-0 -z-10 scale-125 opacity-65 blur-2xl"><Cover title={song.title} src={song.thumbnailUrl} sizes="200px" className="size-full rounded-none" /></div>
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-b from-black/10 to-black/75" />
      <Cover title={song.title} src={song.thumbnailUrl} sizes="(max-width: 640px) 70vw, 400px" className={cn("w-[68%] rounded-xl shadow-2xl transition-transform duration-500", playing && "scale-[1.03]")} />
      <div className="flex w-full items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-xl leading-tight font-bold sm:text-2xl">{song.title}</p>
          <p className="mt-1 flex items-center gap-2 truncate text-sm text-white/75">{playing && <Equalizer playing bars={3} className="h-3" barClassName="bg-play" />}{song.artist}</p>
        </div>
        <SongButton song={song} queue={queue} className="size-14" />
        <SongMenu song={song} tone="onDark" className="-mr-3 -ml-2" />
      </div>
    </div>
  );
}

function Battle({ post }: { post: Post }) {
  const [mine, setMine] = React.useState(post.vote);
  const [votes, setVotes] = React.useState(post.votes);
  const total = votes[0] + votes[1];
  const share = (i: 0 | 1) => Math.round((votes[i] / (total || 1)) * 100);

  async function vote(i: 0 | 1) {
    if (mine === i) return;
    const before = { mine, votes };
    const next: [number, number] = [...votes];
    next[i]++;
    if (mine !== null) next[mine]--;
    setMine(i);
    setVotes(next);
    if (!(await voteAction(post.id, i).catch(() => null))?.ok) { setMine(before.mine); setVotes(before.votes); toast.error("Your vote didn’t go through. Please try again."); }
  }

  return (
    <div className="relative flex w-full flex-col">
      <div className="grid grow grid-cols-2 gap-0.5">
        {([0, 1] as const).map((i) => {
          const song = post.tracks[i];
          return (
            <div key={i} className="relative isolate grid min-w-0 items-end overflow-hidden bg-black text-white before:col-start-1 before:row-start-1 before:pt-[133%]">
              <Cover title={song.title} src={song.thumbnailUrl} sizes="(max-width: 640px) 50vw, 300px" className={cn("absolute inset-0 -z-20 aspect-auto size-full rounded-none transition duration-500 [&_img]:scale-[1.4]", mine !== null && mine !== i && "opacity-55 grayscale")} />
              <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-black via-black/35 to-transparent" />
              {mine !== null && <div aria-hidden="true" className={cn("absolute inset-x-0 bottom-0 -z-10 transition-[height] duration-700", mine === i ? "bg-brand/55" : "bg-white/15")} style={{ height: `${share(i)}%` }} />}
              <SongButton song={song} queue={post.tracks} className={cn("absolute top-3", i ? "right-3" : "left-3")} />
              <SongMenu song={song} tone="onDark" className={cn("absolute top-16 bg-black/35 backdrop-blur-sm", i ? "right-4" : "left-4")} />
              <div className="col-start-1 row-start-1 min-w-0 p-3 sm:p-4">
                {mine !== null && <p className="text-4xl font-extrabold tabular-nums sm:text-5xl">{share(i)}%</p>}
                <p className="line-clamp-2 text-base leading-tight font-bold sm:text-lg">{song.title}</p>
                <p className="truncate text-sm text-white/75">{song.artist}</p>
                <button type="button" aria-pressed={mine === i} aria-label={`Vote for ${song.title}`} onClick={() => void vote(i)} className={cn("mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-full text-sm font-bold transition active:scale-95", mine === i ? "bg-white text-black" : "bg-white/20 backdrop-blur-md hover:bg-white/30")}>
                  {mine === i ? <><Check className="size-4" strokeWidth={3} />Your pick</> : mine === null ? "Vote" : "Switch"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <span aria-hidden="true" className="absolute top-[18%] left-1/2 grid size-13 -translate-1/2 place-items-center rounded-full bg-brand-strong text-white shadow-xl ring-4 ring-black/40"><Swords className="size-6" /></span>
      <p className="bg-black pt-1 pb-2.5 text-center text-xs font-medium text-white/70">{total === 0 ? "Be the first to vote" : `${formatCompactCount(total)} ${total === 1 ? "vote" : "votes"}`}</p>
    </div>
  );
}

function CharacterBody({ card }: { card: NonNullable<Post["card"]> }) {
  const tone = TONES[card.character.look.color];
  return (
    <div className="@container grid items-center" style={{ background: tone.back, color: tone.deep }}>
      <div className="grid items-center gap-x-4 @md:grid-cols-2">
        <CharacterArt look={card.character.look} dancing className="mx-auto w-3/4 @md:w-full" />
        <div className="px-6 pb-7 @md:py-6 @md:pl-0">
          <p className="text-sm font-semibold">Level {card.level}</p>
          <p className="text-3xl leading-none font-extrabold tracking-tight text-balance">{card.title}</p>
          <p className="mt-2 mb-4 text-sm">{card.line}</p>
          <Traits traits={card.character.traits.slice(0, 4)} compact />
        </div>
      </div>
    </div>
  );
}

function SharePane({ postId, onClose }: { postId: string; onClose: () => void }) {
  const [people, setPeople] = React.useState<Person[]>([]);
  const [note, setNote] = React.useState("");
  const [busy, start] = React.useTransition();
  return (
    <Pane title="Send to" onClose={onClose}>
      <PeoplePicker picked={people} onChange={setPeople} />
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Add a message" aria-label="Add a message" className="mt-3 h-11 rounded-full bg-foreground/8 px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-foreground sm:text-sm" />
      <button
        type="button"
        disabled={!people.length || busy}
        className={cn(SOLID, "mt-3 h-11")}
        onClick={() => start(async () => {
          const res = await sharePostAction(postId, people.map((p) => p.id), note).catch(() => null);
          if (!res?.ok) return void toast.error("That didn’t send. Please try again.");
          toast.success(res.sent === 1 ? `Sent to ${people[0].name.split(" ")[0]}.` : `Sent to ${res.sent} people.`);
          onClose();
        })}
      >
        {people.length > 1 ? `Send to ${people.length} people` : "Send"}
      </button>
    </Pane>
  );
}
