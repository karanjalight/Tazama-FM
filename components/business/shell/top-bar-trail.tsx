"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";

import { OVERVIEW_NAV_ITEM, isBusinessNavActive, navSections, resolveNavHref } from "@/components/business/business-nav-items";
import type { BusinessVertical } from "@/lib/business/verticals";

/** Back, and where this page sits in the sidebar. */
export function TopBarTrail({ vertical, showStaff, defaultBranchSlug }: { vertical: BusinessVertical; showStaff: boolean; defaultBranchSlug: string | null }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  if (pathname === OVERVIEW_NAV_ITEM.href) return <p className="text-sm font-medium text-foreground">Overview</p>;

  // The longest matching link is the page itself or its closest parent.
  const here = navSections(vertical, showStaff)
    .flatMap((section) => section.items.map((item) => ({ section: section.label, item: resolveNavHref(item, defaultBranchSlug) })))
    .filter(({ item }) => isBusinessNavActive(item, pathname))
    .sort((a, b) => b.item.href!.length - a.item.href!.length)[0];

  return (
    <div className="flex min-w-0 items-center gap-4">
      <button
        type="button"
        aria-label="Back"
        onClick={() => router.back()}
        className="grid size-9 shrink-0 place-items-center rounded-full text-foreground transition-colors hover:bg-muted"
      >
        <ArrowLeft className="size-4.5" />
      </button>
      {here && (
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
          <span className="truncate text-muted-foreground">{here.section}</span>
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <Link href={here.item.href!} className="truncate font-medium text-foreground">{here.item.label}</Link>
        </nav>
      )}
    </div>
  );
}
