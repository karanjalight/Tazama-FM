import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export function PromoBanner() {
  return (
    <section className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-foreground">Earn from your screens</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Let advertisers book them. Nothing plays until you approve it.</p>
      </div>
      <Link href="/business/advertisements/outside-ads" className={buttonVariants({ size: "pill" })}>See outside ads</Link>
    </section>
  );
}
