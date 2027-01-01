"use client";

import Link from "next/link";

import type { Person } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";
import { FollowButton } from "./buttons";
import { CharacterArt } from "./character-art";

/** Why this person might be worth a follow, in a few true words. */
export function why(p: Person): string {
  if (p.match?.artists.length) return `You both play ${p.match.artists.slice(0, 2).join(" and ")}`;
  if (p.match?.genres.length) return `You both love ${p.match.genres.slice(0, 2).join(" and ")}`;
  if (p.followsYou) return "Follows you";
  return p.bio || p.character.line;
}

export function MatchPill({ person, className }: { person: Person; className?: string }) {
  if (!person.match || person.match.percent < 20) return null;
  return <span className={cn("rounded-full bg-black/75 px-2.5 py-1 text-xs font-bold text-white tabular-nums", className)}>{person.match.percent}% match</span>;
}

export function PersonCard({ person, className }: { person: Person; className?: string }) {
  return (
    <div className={cn("relative flex flex-col overflow-hidden rounded-2xl bg-card", className)}>
      <Link href={`/dashboard/people/${person.handle}`} prefetch={false} className="group block">
        <span className="relative block overflow-hidden">
          <CharacterArt look={person.character.look} dancing={person.last?.live} className="w-full transition-transform duration-300 group-hover:scale-105" />
          <MatchPill person={person} className="absolute top-2.5 left-2.5" />
        </span>
        <span className="block px-3.5 pt-3">
          <span className="block truncate text-base font-bold">{person.name}</span>
          <span className="block truncate text-sm font-medium text-muted-foreground">{person.character.title}</span>
          <span className="mt-1.5 line-clamp-2 min-h-8 text-xs text-muted-foreground">{why(person)}</span>
        </span>
      </Link>
      <div className="mt-auto p-3.5 pt-2.5"><FollowButton person={person} className="w-full" /></div>
    </div>
  );
}

export function PersonLine({ person, note, follow = true }: { person: Person; note?: React.ReactNode; follow?: boolean }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <Avatar person={person} link className="size-12" />
      <Link href={`/dashboard/people/${person.handle}`} prefetch={false} className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{person.name}{person.you && " (you)"}</span>
        <span className="block truncate text-xs text-muted-foreground">{note ?? person.character.title}</span>
      </Link>
      {follow && !person.you && <FollowButton person={person} className="h-8 px-3.5" />}
    </div>
  );
}
