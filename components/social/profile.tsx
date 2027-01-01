"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import { Ban, Blend, Ellipsis, Flag, Flame, Heart, Link2, Lock, MessageCircle, Music, Pencil, Share, Swords } from "lucide-react";
import { toast } from "sonner";

import { reportAction } from "@/app/dashboard/people/actions";
import { Equalizer } from "@/components/brand/equalizer";
import { Cover } from "@/components/cover";
import { Shelf } from "@/components/listen/shelf";
import { BADGE_META } from "@/lib/gamification/rules";
import { genreLabel } from "@/lib/genres";
import { blockUserAction, unblockUserAction } from "@/lib/social/actions";
import { levelOf } from "@/lib/social/character";
import type { Listening } from "@/lib/social/mind";
import type { FeedPage, Person, Post, Song } from "@/lib/social/types";
import { cn, formatCompactCount, formatRelativeTime } from "@/lib/utils";
import { FollowButton, MessageButton, SongButton, useSong } from "./buttons";
import { SOFT, SOLID } from "./pills";
import { CharacterArt, TONES } from "./character-art";
import { NewPost } from "./new-post";
import { Pane } from "./pane";
import { PersonLine } from "./person-card";
import { SongLine } from "./song-picker";
import { Traits } from "./traits";

const ITEM = "flex w-full cursor-default items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none select-none data-highlighted:bg-muted";

export function Profile({ person, first, listening, badges }: { person: Person; first: FeedPage; listening: Listening | null; badges: string[] }) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"posts" | "listening" | "character">(listening && !first.posts.length ? "listening" : "posts");
  const [followers, setFollowers] = React.useState(person.followers);
  const [list, setList] = React.useState<"followers" | "following" | null>(null);
  const [posts, setPosts] = React.useState(first);
  const [sharing, setSharing] = React.useState(false);
  const tone = TONES[person.character.look.color];
  const { level, into, need } = levelOf(person.points);
  const firstName = person.name.split(" ")[0];

  async function block() {
    const res = await (person.youBlocked ? unblockUserAction : blockUserAction)(person.id).catch(() => null);
    if (!res?.ok) return void toast.error("That didn’t work. Please try again.");
    toast.success(person.youBlocked ? `${firstName} is unblocked.` : `${firstName} is blocked. You won’t see each other.`);
    router.refresh();
  }
  const copy = () => navigator.clipboard.writeText(`${location.origin}/dashboard/people/${person.handle}`).then(() => toast.success("Link copied."), () => toast.error("Copying isn’t allowed here."));
  async function more() {
    const res = (await fetch(`/api/social/feed?scope=user&user=${person.id}&before=${encodeURIComponent(posts.next!)}`).then((r) => r.json()).catch(() => null)) as FeedPage | null;
    if (!res?.posts) return void toast.error("That didn’t load. Please try again.");
    setPosts({ posts: [...posts.posts, ...res.posts], next: res.next });
  }

  return (
    <div className="@container mx-auto max-w-5xl">
      <section className="overflow-hidden rounded-3xl" style={{ background: tone.back, color: tone.deep }}>
        <div className="grid items-center @2xl:grid-cols-[minmax(0,20rem)_1fr]">
          <CharacterArt look={person.character.look} dancing={person.last?.live} label={`${person.name}’s character`} className="mx-auto w-64 @2xl:w-full" />
          <div className="px-5 pb-6 @2xl:py-8 @2xl:pr-8 @2xl:pl-4">
            <p className="text-sm font-semibold">@{person.handle}{person.followsYou && " · follows you"}</p>
            <h1 className="text-4xl leading-none font-extrabold tracking-tight text-balance @2xl:text-5xl">{person.name}</h1>
            <p className="mt-2 text-lg leading-tight font-bold">{person.character.title}</p>
            {person.bio && <p className="mt-2 max-w-prose text-sm break-words whitespace-pre-line">{person.bio}</p>}
            <div className="mt-4 flex gap-6 text-sm">
              <span><b className="block text-xl tabular-nums">{formatCompactCount(person.posts)}</b>{person.posts === 1 ? "post" : "posts"}</span>
              <button type="button" className="text-left hover:underline" onClick={() => setList("followers")}><b className="block text-xl tabular-nums">{formatCompactCount(followers)}</b>{followers === 1 ? "follower" : "followers"}</button>
              <button type="button" className="text-left hover:underline" onClick={() => setList("following")}><b className="block text-xl tabular-nums">{formatCompactCount(person.following)}</b>following</button>
            </div>
            <div className="mt-4 max-w-sm">
              <p className="text-sm font-bold">Level {level}</p>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-current/15"><div className="h-full rounded-full bg-current" style={{ width: `${(into / need) * 100}%` }} /></div>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {person.you ? (
          <><Link href="/dashboard/people/studio" className={SOLID}><Pencil className="size-4" />Edit character</Link><button type="button" onClick={() => setSharing(true)} className={SOFT}><Share className="size-4" />Post it</button></>
        ) : person.youBlocked ? (
          <button type="button" onClick={() => void block()} className={SOLID}>Unblock {firstName}</button>
        ) : (
          <><FollowButton person={person} onChange={(on) => setFollowers((n) => n + (on ? 1 : -1))} /><MessageButton personId={person.id} />{person.open && <Link href={`/dashboard/people/${person.handle}/blend`} className={SOFT}><Blend className="size-4" />Blend</Link>}</>
        )}
        <Menu.Root>
          <Menu.Trigger aria-label="More" className="grid size-9 place-items-center rounded-full bg-foreground/8 hover:bg-foreground/15"><Ellipsis className="size-5" /></Menu.Trigger>
          <Menu.Portal><Menu.Positioner align="start" sideOffset={4} className="z-50"><Menu.Popup className="min-w-48 rounded-xl border border-border bg-popover p-1.5 shadow-lift outline-none">
            <Menu.Item className={ITEM} onClick={() => void copy()}><Link2 className="size-4" />Copy link</Menu.Item>
            {!person.you && <Menu.Item className={cn(ITEM, "text-brand")} onClick={() => void block()}><Ban className="size-4" />{person.youBlocked ? "Unblock" : "Block"} {firstName}</Menu.Item>}
            {!person.you && <Menu.Item className={cn(ITEM, "text-brand")} onClick={() => void reportAction("person", person.id).then((r) => (r.ok ? toast.success("Thanks, we’ve got your report.") : toast.error("That didn’t work. Please try again.")))}><Flag className="size-4" />Report {firstName}</Menu.Item>}
          </Menu.Popup></Menu.Positioner></Menu.Portal>
        </Menu.Root>
      </div>

      {!person.youBlocked && (
        <>
          {person.match && person.match.percent >= 20 && (
            <div className="mt-4 flex items-center gap-4 rounded-2xl bg-card p-4">
              <p className="text-4xl font-extrabold tracking-tight tabular-nums">{person.match.percent}%</p>
              <p className="min-w-0 text-sm"><b className="block font-semibold">taste match</b><span className="text-muted-foreground">{person.match.artists.length ? `You both play ${person.match.artists.slice(0, 3).join(", ")}.` : person.match.genres.length ? `You both love ${person.match.genres.slice(0, 3).join(", ")}.` : "Close enough to trade songs."}</span></p>
            </div>
          )}
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 @2xl:grid-cols-[repeat(2,minmax(0,1fr))]">
            {person.last && <SongBox label={person.last.live ? "Listening now" : `Last played ${formatRelativeTime(person.last.at)}`} song={person.last} live={person.last.live} />}
            {person.anthem && <SongBox label={person.you ? "Your anthem" : `${firstName}’s anthem`} song={person.anthem} />}
          </div>

          <div role="tablist" aria-label="Profile" className="mt-6 flex border-b border-border">
            {(["posts", "listening", "character"] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("-mb-px flex-1 border-b-2 py-3 text-sm font-semibold capitalize sm:flex-none sm:px-6", tab === t ? "border-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{t}</button>)}
          </div>
          <div className="pt-5">
            {tab === "posts" && (posts.posts.length ? (
              <>
                <ul className="-mx-4 grid grid-cols-3 gap-0.5 sm:mx-0 sm:gap-2">{posts.posts.map((p) => <li key={p.id}><Tile post={p} /></li>)}</ul>
                {posts.next && <button type="button" onClick={() => void more()} className={cn(SOFT, "mx-auto mt-5 flex")}>Show more</button>}
              </>
            ) : <p className="py-14 text-center text-sm text-muted-foreground">{person.you ? "Nothing posted yet. Share a song from the People page." : `${firstName} hasn’t posted yet.`}</p>)}
            {tab === "listening" && (listening ? <ListeningTab it={listening} you={person.you} name={firstName} /> : <p className="flex flex-col items-center gap-3 py-14 text-center text-sm text-muted-foreground"><Lock className="size-6" />{firstName} keeps their listening private.</p>)}
            {tab === "character" && (
              <div className="grid gap-8 @2xl:grid-cols-2">
                <div>
                  <h2 className="text-xl font-bold">{person.character.title}</h2>
                  <p className="mt-1 mb-5 text-muted-foreground">{person.character.line}</p>
                  <Traits traits={person.character.traits} />
                </div>
                <div className="space-y-6">
                  {person.character.genres.length > 0 && <div><h3 className="mb-2 font-bold">Made of</h3><p className="flex flex-wrap gap-2">{person.character.genres.map((g) => <Link key={g} href={`/dashboard/browse/${g}`} prefetch={false} className={cn(SOFT, "h-8 px-3.5")}>{genreLabel(g)}</Link>)}</p></div>}
                  <div><h3 className="mb-2 font-bold">Badges</h3>{badges.length ? <ul className="grid grid-cols-2 gap-2">{badges.map((b) => BADGE_META[b] && <li key={b} className="rounded-xl bg-card p-3"><p className="text-sm font-semibold">{BADGE_META[b].label}</p><p className="text-xs text-muted-foreground">{BADGE_META[b].description}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">None yet. The first one comes with the first song.</p>}</div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
      {list && <Follows userId={person.id} which={list} onClose={() => setList(null)} />}
      {sharing && <NewPost kind="character" onClose={() => setSharing(false)} onPosted={(p) => { setPosts({ ...posts, posts: [p, ...posts.posts] }); setTab("posts"); toast.success("Posted."); }} />}
    </div>
  );
}

function SongBox({ label, song, live }: { label: string; song: Song; live?: boolean }) {
  return (
    <div className="min-w-0 rounded-2xl bg-card p-2">
      <p className="flex items-center gap-2 px-2 pt-1 text-xs font-semibold text-muted-foreground" suppressHydrationWarning>{live && <Equalizer playing bars={3} className="h-3" barClassName="bg-play" />}{label}</p>
      <SongLine song={song}><SongButton song={song} className="size-10 shadow-none" /></SongLine>
    </div>
  );
}

function Tile({ post }: { post: Post }) {
  const [a, b] = post.tracks;
  const Icon = post.kind === "battle" ? Swords : Music;
  return (
    <Link href={`/dashboard/people/post/${post.id}`} prefetch={false} aria-label={post.caption || a?.title || post.card?.title} className="group relative block aspect-square overflow-hidden bg-muted sm:rounded-lg">
      {post.card ? <CharacterArt look={post.card.character.look} className="size-full" /> : <span className="flex size-full"><Cover title={a.title} src={a.thumbnailUrl} sizes="(max-width: 640px) 33vw, 300px" className="aspect-auto h-full flex-1 rounded-none" />{b && <Cover title={b.title} src={b.thumbnailUrl} sizes="150px" className="aspect-auto h-full flex-1 rounded-none" />}</span>}
      {!post.card && <Icon className="absolute top-2 right-2 size-4.5 text-white drop-shadow-md" />}
      <span className="absolute inset-0 flex items-center justify-center gap-4 bg-black/50 text-sm font-bold text-white opacity-0 transition-opacity group-hover:opacity-100"><span className="flex items-center gap-1"><Heart className="size-4.5 fill-current" />{post.likes}</span><span className="flex items-center gap-1"><MessageCircle className="size-4.5 fill-current" />{post.comments}</span></span>
    </Link>
  );
}

function ListeningTab({ it, you, name }: { it: Listening; you: boolean; name: string }) {
  if (!it.recent.length) return <p className="py-14 text-center text-sm text-muted-foreground">{you ? "Play something and it shows up here." : `${name} hasn’t played anything lately.`}</p>;
  return (
    <div className="space-y-8">
      <p className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground"><span><b className="text-foreground tabular-nums">{it.songs}</b> different songs</span>{it.streak > 1 && <span className="flex items-center gap-1"><Flame className="size-4 text-orange-500" /><b className="text-foreground tabular-nums">{it.streak}</b> days in a row</span>}</p>
      {it.repeat.length > 0 && <section><h2 className="mb-2 text-xl font-bold">On repeat</h2><ol className="grid grid-cols-[minmax(0,1fr)] gap-x-4 @2xl:grid-cols-[repeat(2,minmax(0,1fr))]">{it.repeat.map((s) => <li key={s.youtubeId}><Row song={s} queue={it.repeat} note={`${s.times} plays this month`} /></li>)}</ol></section>}
      {it.artists.length > 1 && <Shelf title="Favourite artists">{it.artists.map((a) => {
        const inside = <><Cover title={a.name} src={a.image ?? undefined} sizes="120px" className="rounded-full" /><span className="mt-2 block truncate text-sm font-semibold">{a.name}</span></>;
        const box = "block w-28 shrink-0 p-2 text-center sm:w-34";
        return a.slug ? <Link key={a.key} href={`/dashboard/artists/${a.slug}`} prefetch={false} className={cn(box, "rounded-xl hover:bg-foreground/6")}>{inside}</Link> : <span key={a.key} className={box}>{inside}</span>;
      })}</Shelf>}
      <section><h2 className="mb-2 text-xl font-bold">Lately</h2><ul className="grid grid-cols-[minmax(0,1fr)] gap-x-4 @2xl:grid-cols-[repeat(2,minmax(0,1fr))]">{it.recent.map((s) => <li key={s.youtubeId}><Row song={s} queue={it.recent} note={formatRelativeTime(s.at)} /></li>)}</ul></section>
    </div>
  );
}

function Row({ song, queue, note }: { song: Song; queue: Song[]; note: string }) {
  const { playing, toggle } = useSong(song, queue);
  return <SongLine song={song} note={note} onPick={toggle}>{playing && <Equalizer playing bars={3} className="h-3.5" barClassName="bg-play" />}</SongLine>;
}

function Follows({ userId, which, onClose }: { userId: string; which: "followers" | "following"; onClose: () => void }) {
  const [people, setPeople] = React.useState<Person[] | null>(null);
  React.useEffect(() => {
    void fetch(`/api/social/people?list=${which}&user=${userId}`).then((r) => r.json()).then((d: { people?: Person[] }) => setPeople(d.people ?? []), () => setPeople([]));
  }, [userId, which]);
  return (
    <Pane title={which === "followers" ? "Followers" : "Following"} onClose={onClose}>
      <div className="min-h-56 flex-1 overflow-y-auto">{people?.map((p) => <PersonLine key={p.id} person={p} />)}{people?.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">No one here yet.</p>}</div>
    </Pane>
  );
}
