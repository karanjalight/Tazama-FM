"use client";

import * as React from "react";
import Link from "next/link";
import { ImagePlus, Loader2, Music, Swords, UserRound } from "lucide-react";

import type { FeedPage, Person, Post, Story } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";
import { SongButton } from "./buttons";
import { SOFT, SOLID } from "./pills";
import { useMe } from "./me";
import { NewPost } from "./new-post";
import { PersonCard } from "./person-card";
import { PostCard } from "./post-card";
import { SongLine } from "./song-picker";

type Scope = "all" | "following";

/** The posts people see first, and more as they scroll. */
export function Feed({ first, daily, people, stories }: { first: FeedPage; daily: Post | null; people: Person[]; stories: Story[] }) {
  const me = useMe();
  const [scope, setScope] = React.useState<Scope>("all");
  const [pages, setPages] = React.useState<Record<Scope, FeedPage | null>>({ all: first, following: null });
  const [failed, setFailed] = React.useState(false);
  const [posting, setPosting] = React.useState<Post["kind"] | null>(null);
  const page = pages[scope];

  const load = React.useCallback(async (which: Scope, before: string | null) => {
    setFailed(false);
    try {
      const res = await fetch(`/api/social/feed?scope=${which}${before ? `&before=${encodeURIComponent(before)}` : ""}`);
      if (!res.ok) throw new Error();
      const more = (await res.json()) as FeedPage;
      setPages((p) => {
        const have = before ? (p[which]?.posts ?? []) : [];
        const ids = new Set(have.map((x) => x.id));
        return { ...p, [which]: { posts: [...have, ...more.posts.filter((x) => !ids.has(x.id))], next: more.next } };
      });
    } catch { setFailed(true); }
  }, []);

  function choose(s: Scope) {
    setScope(s);
    if (!pages[s]) void load(s, null);
  }

  const posts = (page?.posts ?? []).filter((p) => p.id !== daily?.id);
  const songs = [...new Map(posts.filter((p) => p.kind === "track").map((p) => [p.tracks[0].youtubeId, p.tracks[0]])).values()];
  const drop = (id: string) => setPages((p) => ({ ...p, [scope]: p[scope] && { ...p[scope], posts: p[scope].posts.filter((x) => x.id !== id) } }));

  // Things worth seeing between posts, so a quiet day still has plenty in it.
  const between: [number, React.ReactNode][] = scope === "all" ? [
    [1, people.length > 0 && <Meet key="meet" people={people} />],
    [4, <Heard key="heard" stories={stories} />],
  ] : [];
  const list: React.ReactNode[] = posts.map((p) => <PostCard key={p.id} post={p} queue={songs} onGone={() => drop(p.id)} />);
  between.reverse().forEach(([at, node]) => list.splice(Math.min(at, list.length), 0, node));

  return (
    <div className="@container space-y-4 sm:space-y-6">
      <div className="flex items-center gap-3 rounded-2xl bg-card p-3">
        <Avatar person={me} link className="size-11" dot={false} />
        <button type="button" onClick={() => setPosting("track")} className="h-11 min-w-0 flex-1 truncate rounded-full bg-foreground/8 px-4 text-left text-sm text-muted-foreground transition-colors hover:bg-foreground/12">What’s on repeat, {me.name.split(" ")[0]}?</button>
        {([["track", Music, "Post a song"], ["battle", Swords, "Start a battle"], ["character", UserRound, "Share your character"]] as const).map(([kind, Icon, label]) => (
          <button key={kind} type="button" onClick={() => setPosting(kind)} aria-label={label} title={label} className={cn("size-10 place-items-center rounded-full text-muted-foreground hover:bg-foreground/8 hover:text-foreground", kind === "battle" ? "grid" : "hidden sm:grid")}><Icon className="size-5" /></button>
        ))}
      </div>

      <div role="tablist" aria-label="Whose posts" className="flex gap-2">
        {([["all", "For you"], ["following", "Following"]] as const).map(([s, label]) => <button key={s} type="button" role="tab" aria-selected={scope === s} onClick={() => choose(s)} className={cn(scope === s ? SOLID : SOFT, "h-8 px-3.5")}>{label}</button>)}
      </div>

      <div className="grid grid-flow-dense grid-cols-[minmax(0,1fr)] gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">
        {scope === "all" && daily && <PostCard post={daily} />}
        {list}
      </div>
      {page && !posts.length && (
        <div className="rounded-2xl border border-dashed border-foreground/20 px-6 py-12 text-center">
          <ImagePlus className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 text-lg font-bold">{scope === "following" ? "Nothing here yet" : "Set the tone"}</p>
          <p className="mx-auto mt-1 max-w-72 text-sm text-muted-foreground">{scope === "following" ? "Posts from people you follow show up here. Go and find your crowd." : "Post the song you can’t stop playing and see who feels it too."}</p>
          {scope === "following" ? <Link href="/dashboard/people?tab=discover" className={cn(SOLID, "mt-5")}>Find people</Link> : <button type="button" onClick={() => setPosting("track")} className={cn(SOLID, "mt-5")}>Post a song</button>}
        </div>
      )}
      {failed ? <button type="button" onClick={() => void load(scope, page?.next ?? null)} className={cn(SOFT, "mx-auto flex")}>That didn’t load. Try again</button> : (!page || page.next) && <More key={`${scope}:${page?.next}`} onSeen={() => page?.next && void load(scope, page.next)} />}
      {posting && <NewPost kind={posting} onClose={() => setPosting(null)} onPosted={(p) => setPages((all) => ({ all: { posts: [p, ...(all.all?.posts ?? [])], next: all.all?.next ?? null }, following: all.following && { ...all.following, posts: [p, ...all.following.posts] } }))} />}
    </div>
  );
}

/** Loads the next page just before it's needed. */
function More({ onSeen }: { onSeen: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const seen = React.useRef(onSeen);
  React.useEffect(() => { seen.current = onSeen; });
  React.useEffect(() => {
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) { watch.disconnect(); seen.current(); } }, { rootMargin: "900px" });
    if (ref.current) watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  return <div ref={ref} className="grid h-20 place-items-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>;
}

function Meet({ people }: { people: Person[] }) {
  return (
    <section aria-label="People with your taste" className="col-span-full min-w-0">
      <div className="mb-3 flex items-baseline justify-between"><h2 className="text-lg font-bold">People with your taste</h2><Link href="/dashboard/people?tab=discover" className="text-sm font-semibold text-muted-foreground hover:text-foreground">See all</Link></div>
      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">{people.slice(0, 10).map((p) => <PersonCard key={p.id} person={p} className="w-44 shrink-0" />)}</div>
    </section>
  );
}

/** Real plays from the last day, one per person. */
function Heard({ stories }: { stories: Story[] }) {
  const plays = stories.filter((s) => !s.you).slice(0, 5);
  if (plays.length < 2) return null;
  const songs = plays.map((s) => s.songs[0]);
  return (
    <section aria-label="Heard around Tazama" className="col-span-full rounded-2xl bg-card p-4">
      <h2 className="text-lg font-bold">Heard around Tazama</h2>
      <ul className="-mx-2 mt-1 grid-cols-2 gap-x-6 @2xl:grid">
        {plays.map((s) => (
          <li key={s.person.id} className="flex items-center gap-1 pl-2">
            <Avatar person={s.person} link className="size-9" />
            <div className="min-w-0 flex-1"><SongLine menu song={s.songs[0]} note={s.person.name.split(" ")[0]}><SongButton song={s.songs[0]} queue={songs} className="size-9 shadow-none" /></SongLine></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
