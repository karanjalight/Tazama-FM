import type { Metadata } from "next";

import { SearchExperience } from "@/components/search/search-experience";
import { getCurrentProfile } from "@/lib/auth/profile";
import { FEATURED_GENRES, GENRES, genreCacheKey, genreLabel } from "@/lib/genres";
import { getCatalog } from "@/lib/music/catalog";
import { buildCharts } from "@/lib/music/home";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [{ q }, profile, catalog] = await Promise.all([searchParams, getCurrentProfile(), getCatalog()]);
  const initialQuery = typeof q === "string" ? q.slice(0, 120) : "";

  const stock = new Map<string, number>();
  for (const s of catalog.songs) for (const t of s.tags.slice(0, 2)) stock.set(t, (stock.get(t) ?? 0) + 1);
  const tile = (value: string) => ({ value, label: genreLabel(value), songs: stock.get(value) ?? 0 });
  const mine = [...new Set((profile?.genrePreferences ?? []).map(genreCacheKey))];
  // Theirs, then the well-known ones, then every other genre with enough to play.
  const rest = [...new Set([...FEATURED_GENRES.map((g) => g.value), ...GENRES.filter((g) => (stock.get(g.value) ?? 0) >= 8).map((g) => g.value)])].filter((g) => !mine.includes(g));
  const hot = (buildCharts(catalog, "KE")[0]?.entries ?? []).slice(0, 12).map((e) => e.track);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Search</h1>
      <SearchExperience key={initialQuery} initialQuery={initialQuery} mine={mine.map(tile)} genres={rest.map(tile)} hot={hot} />
    </div>
  );
}
