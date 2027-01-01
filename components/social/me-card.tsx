import Link from "next/link";

import { levelOf } from "@/lib/social/character";
import type { Person } from "@/lib/social/types";
import { formatCompactCount } from "@/lib/utils";
import { CharacterArt, TONES } from "./character-art";
import { PersonLine } from "./person-card";

/** Beside the feed on wide screens: you, and who to follow. */
export function Rail({ me, people }: { me: Person; people: Person[] }) {
  const tone = TONES[me.character.look.color];
  const { level, into, need } = levelOf(me.points);
  return (
    <aside className="sticky top-20 hidden w-80 shrink-0 space-y-6 @4xl:block">
      <div className="overflow-hidden rounded-2xl" style={{ background: tone.back, color: tone.deep }}>
        <Link href={`/dashboard/people/${me.handle}`} className="block">
          <CharacterArt look={me.character.look} dancing={me.last?.live} className="mx-auto w-52" />
          <span className="block px-5"><span className="block text-2xl leading-none font-extrabold tracking-tight text-balance">{me.character.title}</span><span className="mt-1.5 block text-sm">{me.character.line}</span></span>
        </Link>
        <div className="p-5 pt-4">
          <p className="flex justify-between text-sm font-semibold"><span>Level {level}</span><span className="tabular-nums">{need - into} points to go</span></p>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-current/15"><div className="h-full rounded-full bg-current" style={{ width: `${(into / need) * 100}%` }} /></div>
          <p className="mt-4 flex gap-5 text-sm"><span><b>{formatCompactCount(me.followers)}</b> {me.followers === 1 ? "follower" : "followers"}</span><span><b>{formatCompactCount(me.following)}</b> following</span></p>
          <Link href="/dashboard/people/studio" className="mt-4 grid h-10 place-items-center rounded-full text-sm font-bold text-white transition hover:opacity-90" style={{ background: tone.deep }}>Dress your character</Link>
        </div>
      </div>
      {people.length > 0 && <div><h2 className="font-bold">Who to follow</h2>{people.slice(0, 5).map((p) => <PersonLine key={p.id} person={p} note={p.match ? `${p.match.percent}% match` : undefined} />)}</div>}
    </aside>
  );
}
