import Link from "next/link";

import { Cover } from "@/components/cover";
import { posterGradient } from "@/lib/poster-colors";

/** A browse category: a colour of its own, with a tilted cover tucked in the corner. */
export function GenreTile({ value, label, cover }: { value: string; label: string; cover?: string | null }) {
  return (
    <Link
      href={`/dashboard/browse/${value}`}
      aria-label={`Browse ${label}`}
      className="group relative block aspect-16/9 overflow-hidden rounded-xl text-white"
      style={{ background: posterGradient(value) }}
    >
      <span className="absolute top-3 left-3.5 max-w-[70%] text-lg leading-tight font-bold text-balance sm:text-xl">{label}</span>
      <Cover
        title={label}
        src={cover ?? undefined}
        sizes="120px"
        className="absolute -right-[6%] -bottom-[10%] w-[42%] rotate-[24deg] rounded-md shadow-lift transition-transform duration-300 group-hover:scale-105"
      />
    </Link>
  );
}
