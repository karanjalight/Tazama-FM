import type { Metadata } from "next";

import { SearchExperience } from "@/components/search/search-experience";

export const metadata: Metadata = {
  title: "Search",
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const initialQuery = typeof q === "string" ? q.slice(0, 200) : "";
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Search</h1>
      <SearchExperience key={initialQuery} initialQuery={initialQuery} />
    </div>
  );
}
