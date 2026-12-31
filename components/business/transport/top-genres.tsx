import { HorizontalBars } from "@/components/business/analytics/charts/horizontal-bars";
import { genreLabel } from "@/lib/genres";
import type { GenreVotes } from "@/lib/transport/shared-playlist";

export function TopGenres({ genres, days }: { genres: GenreVotes[]; days: number }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">What passengers pick</h2>
      <p className="mt-0.5 mb-4 text-sm text-muted-foreground">Passengers choosing each genre, last {days} days</p>
      {genres.length ? (
        <HorizontalBars items={genres.slice(0, 6).map((g) => ({ id: g.genre, name: genreLabel(g.genre), value: g.passengers }))} />
      ) : (
        <p className="text-sm text-muted-foreground">Picks appear here once passengers scan a vehicle&apos;s code and choose their music.</p>
      )}
    </section>
  );
}
