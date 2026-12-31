import { redirect } from "next/navigation";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { BusinessSidebarNav } from "@/components/business/business-sidebar-nav";
import { BusinessBottomNav } from "@/components/business/business-bottom-nav";
import { BusinessTourProvider } from "@/components/business/tour/tour-provider";
import { TourHelpMenu } from "@/components/business/tour/tour-help-menu";
import { AccountMenu } from "@/components/business/shell/account-menu";
import { DarkByDefault } from "@/components/business/shell/dark-by-default";
import { TopBarTrail } from "@/components/business/shell/top-bar-trail";
import { ThemeToggle } from "@/components/theme-toggle";
import { getBusinessViewer, canActOnBranch } from "@/lib/business/viewer";
import type { BusinessVertical } from "@/lib/business/verticals";
import { listBranches } from "@/lib/business/queries";

const ROLE_LABEL: Record<string, string> = {
  owner: "Business Owner",
  admin: "Admin",
  manager: "Manager",
};

const OWNER_LABEL: Partial<Record<BusinessVertical, string>> = { transport: "Sacco Owner", advertiser: "Advertiser" };

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "B";
}

export default async function BusinessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");

  const branches = await listBranches(viewer.businessId);
  const defaultBranch = branches.find((b) => canActOnBranch(viewer, b.id)) ?? null;

  // The tour and the notification bell are about running a venue.
  const venue = viewer.vertical === "venue";
  const showStaff = viewer.role !== "manager";
  const roleLabel = OWNER_LABEL[viewer.role === "owner" ? viewer.vertical : "venue"] ?? ROLE_LABEL[viewer.role] ?? viewer.role;

  const name = viewer.businessName;
  const account = <AccountMenu name={name} role={roleLabel} initials={initialsOf(name)} canEditSettings={showStaff} />;
  const navProps = { vertical: viewer.vertical, showStaff, defaultBranchSlug: defaultBranch?.slug ?? null };

  return (
    <BusinessTourProvider role={viewer.role} tourMeta={viewer.tourMeta ?? null} enabled={venue}>
      <div data-business-shell className="min-h-dvh bg-background text-foreground">
        <DarkByDefault />

        <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col px-4 pt-5 pb-4 sm:flex">
          <Link href="/business/dashboard" aria-label="Tazama Business, overview" className="ml-2 inline-flex w-fit">
            <Logo />
          </Link>
          <div className="no-scrollbar mt-7 min-h-0 flex-1 overflow-y-auto">
            <BusinessSidebarNav {...navProps} />
          </div>
        </aside>

        {/* BusinessBottomNav owns primary navigation on mobile. */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-background/85 px-4 py-3 backdrop-blur-xl sm:hidden">
          <Link href="/business/dashboard" aria-label="Tazama Business, overview">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle className="text-muted-foreground" />
            {venue && <TourHelpMenu />}
            {account}
          </div>
        </header>

        <BusinessBottomNav {...navProps} />

        <main className="sm:pl-64">
          <div className="sticky top-0 z-30 hidden h-18 items-center justify-between gap-6 bg-background/85 px-6 backdrop-blur-xl sm:flex lg:px-8">
            <TopBarTrail {...navProps} />
            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle className="rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" />
              {venue && <TourHelpMenu />}
              {account}
            </div>
          </div>
          {/* pb-28 clears the fixed BusinessBottomNav on mobile. */}
          <div className="mx-auto max-w-[110rem] px-4 pt-2 pb-28 sm:px-6 sm:pb-10 lg:px-8">{children}</div>
        </main>
      </div>
    </BusinessTourProvider>
  );
}
