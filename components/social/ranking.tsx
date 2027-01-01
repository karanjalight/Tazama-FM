import Link from "next/link";

import type { Ranked } from "@/lib/social/people";
import { cn, formatCount } from "@/lib/utils";
import { SOFT, SOLID } from "./pills";
import { CharacterArt } from "./character-art";
import { PersonLine } from "./person-card";

const STEP = ["h-28 bg-amber-400 text-amber-950", "h-20 bg-zinc-300 text-zinc-900", "h-14 bg-orange-400 text-orange-950"];

export function Ranking({ ranked, range, friends }: { ranked: Ranked[]; range: "week" | "all"; friends: boolean }) {
  const href = (r: string, f: boolean) => `/dashboard/people?tab=rankings${r === "all" ? "&range=all" : ""}${f ? "&who=following" : ""}`;
  const pill = (on: boolean) => cn(on ? SOLID : SOFT, "h-8 px-3.5");
  const podium = ranked.length >= 3 ? [ranked[1], ranked[0], ranked[2]] : [];
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Link scroll={false} href={href("week", friends)} aria-current={range === "week" || undefined} className={pill(range === "week")}>This week</Link>
        <Link scroll={false} href={href("all", friends)} aria-current={range === "all" || undefined} className={pill(range === "all")}>All time</Link>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
        <Link scroll={false} href={href(range, !friends)} className={pill(friends)}>Only people I follow</Link>
      </div>
      {podium.length > 0 && (
        <ol className="grid grid-cols-3 items-end gap-2 pt-4" aria-label="Top three">
          {podium.map((r) => (
            <li key={r.person.id} className={cn("text-center", { 1: "order-2", 2: "order-1", 3: "order-3" }[r.place])}>
              <Link href={`/dashboard/people/${r.person.handle}`} prefetch={false} className="block">
                <CharacterArt look={r.person.character.look} dancing={r.place === 1} className={cn("mx-auto rounded-full", r.place === 1 ? "w-28 sm:w-36" : "w-20 sm:w-28")} />
                <span className="mt-2 block truncate text-sm font-bold">{r.person.you ? "You" : r.person.name.split(" ")[0]}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">{formatCount(r.points)} points</span>
                <span className={cn("mt-2 grid place-items-center rounded-t-xl text-4xl font-extrabold", STEP[r.place - 1])}>{r.place}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <ol start={podium.length + 1}>
        {ranked.slice(podium.length).map((r) => (
          <li key={r.person.id} className={cn("flex items-center gap-3 rounded-xl px-2", r.person.you && "bg-card")}>
            <span className="w-7 text-center text-sm font-bold text-muted-foreground tabular-nums">{r.place}</span>
            <div className="min-w-0 flex-1"><PersonLine person={r.person} follow={false} /></div>
            <span className="text-sm font-semibold tabular-nums">{formatCount(r.points)}</span>
          </li>
        ))}
      </ol>
      {!ranked.length && <p className="py-16 text-center text-muted-foreground">No points yet. Play something and take first place.</p>}
      <p className="text-center text-xs text-muted-foreground">You earn points by listening, sharing songs people play, posting, and being followed.</p>
    </div>
  );
}
