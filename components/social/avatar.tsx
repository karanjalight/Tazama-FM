import Link from "next/link";

import type { Face } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { CharacterArt } from "./character-art";

/** Someone's character in a circle, with a green dot while they're listening. */
export function Avatar({ person, className, link, dot = true }: { person: Pick<Face, "name" | "handle" | "character" | "last">; className?: string; link?: boolean; dot?: boolean }) {
  const art = (
    <>
      <CharacterArt look={person.character.look} className="size-full rounded-full" />
      {dot && person.last?.live && <span title="Listening now" className="absolute right-0 bottom-0 size-[26%] max-h-4 max-w-4 rounded-full border-2 border-background bg-play" />}
    </>
  );
  const box = cn("relative block size-10 shrink-0", className);
  return link ? <Link href={`/dashboard/people/${person.handle}`} prefetch={false} aria-label={person.name} className={box}>{art}</Link> : <span className={box}>{art}</span>;
}
