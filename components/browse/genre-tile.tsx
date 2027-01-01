import Image from "next/image";
import Link from "next/link";

import { genrePhoto } from "@/lib/genre-photos";
import { cn } from "@/lib/utils";

/** A genre as a photograph with its name over it. */
export function GenreTile({ value, label, note, className }: { value: string; label: string; note?: string; className?: string }) {
  return (
    <Link href={`/dashboard/browse/${value}`} className={cn("group relative isolate block aspect-4/3 overflow-hidden rounded-xl bg-neutral-800 text-white", className)}>
      <GenrePhoto value={value} className="transition-transform duration-500 group-hover:scale-106" />
      <span className="absolute inset-x-3.5 bottom-3">
        <span className="block text-lg leading-tight font-extrabold tracking-tight text-balance sm:text-xl">{label}</span>
        {note && <span className="mt-0.5 block text-xs font-medium text-white/85">{note}</span>}
      </span>
    </Link>
  );
}

/** The photo and the shade that keeps white lettering readable on it. */
export function GenrePhoto({ value, className, sizes = "(max-width: 640px) 50vw, 280px" }: { value: string; className?: string; sizes?: string }) {
  return (
    <span aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden">
      <Image src={genrePhoto(value)} alt="" fill sizes={sizes} className={cn("object-cover", className)} />
      <span className="absolute inset-0 bg-linear-to-t from-black/85 via-black/25 to-black/5" />
    </span>
  );
}
