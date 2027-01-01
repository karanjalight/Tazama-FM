import { cn } from "@/lib/utils";

/**
 * Top of a collection page (playlist, liked songs, genre): the artwork's colour
 * runs to the panel's edges and fades into the list. Cancels DashboardMain's
 * padding and runs under its top bar, so use it as a page's first element.
 */
export function MusicHeader({
  background,
  art,
  kind,
  title,
  detail,
  actions,
  round,
}: {
  /** CSS background: a gradient, or a cover image. */
  background: string;
  art: React.ReactNode;
  kind: string;
  title: React.ReactNode;
  detail?: React.ReactNode;
  actions?: React.ReactNode;
  /** The art is a circle, so its shadow must be too. */
  round?: boolean;
}) {
  return (
    <header className="relative isolate -mx-4 -mt-4 overflow-hidden px-4 pt-8 sm:-mx-6 sm:px-6 md:-mt-18 md:pt-22 lg:-mx-8 lg:px-8">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <div className={cn("absolute inset-0 scale-110 bg-cover! bg-center!", background.startsWith("url") && "blur-3xl")} style={{ background }} />
        <div className="absolute inset-0 bg-linear-to-b from-black/45 to-black/25" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-linear-to-t from-background to-transparent" />
      </div>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
        <div className={cn("w-48 shrink-0 shadow-[0_12px_48px_rgb(0_0_0/0.5)] sm:w-56", round && "rounded-full")}>{art}</div>
        <div className="min-w-0 flex-1 text-white">
          <p className="text-sm font-semibold">{kind}</p>
          <div className="mt-2 text-4xl leading-[1.05] font-extrabold tracking-tight text-balance break-words sm:text-6xl">{title}</div>
          {detail && <p className="mt-4 text-sm text-white/90">{detail}</p>}
        </div>
      </div>
      <div className="flex min-h-14 items-center gap-4 pt-14 pb-5">{actions}</div>
    </header>
  );
}
