import Link from "next/link";
import { BusFront, Clapperboard, Coins, Eye, Radio, Store } from "lucide-react";

import { formatCount, formatKes } from "@/components/business/advertisements/format";
import { DayBars } from "@/components/business/day-bars";
import { CampaignList } from "@/components/business/network/campaign-list";
import { NetworkSetupNeeded } from "@/components/business/network/network-setup-needed";
import { StatTile, type StatItem } from "@/components/business/stat-tile";
import { buttonVariants } from "@/components/ui/button";
import type { BusinessViewer } from "@/lib/business/types";
import { fillDays, getCampaignsReport, isNetworkReady, listNetworkCampaigns, listNetworkRooms, sumLedger } from "@/lib/network/queries";

const DAYS = 30;

/** An advertiser's overview. Plays are counted; views and cost are worked out
 * from each play (lib/business/ad-estimates.ts) and labelled as estimates. */
export async function AdvertiserDashboard({ viewer }: { viewer: BusinessViewer }) {
  if (!(await isNetworkReady())) return <NetworkSetupNeeded />;
  const [campaigns, rooms] = await Promise.all([listNetworkCampaigns(viewer.businessId), listNetworkRooms()]);
  const report = await getCampaignsReport(campaigns);
  const days = fillDays(report.days, DAYS);
  const recent = sumLedger(days);
  const screens = (kind: "vehicle" | "venue") => rooms.filter((r) => r.kind === kind).reduce((n, r) => n + r.cpms.length, 0);
  const count = (status: string) => campaigns.filter((c) => c.status === status).length;
  const waiting = count("Waiting for approval");

  const stats: StatItem[] = [
    { key: "live", label: "Live campaigns", value: formatCount(count("Live")), sublabel: waiting ? `${waiting} waiting for approval` : undefined, icon: Radio, color: "emerald" },
    { key: "plays", label: "Plays", value: formatCount(recent.plays), sublabel: `Last ${DAYS} days`, icon: Clapperboard, color: "rose" },
    { key: "views", label: "Est. views", value: formatCount(recent.views), sublabel: `Last ${DAYS} days`, icon: Eye, color: "blue" },
    { key: "spend", label: "Est. cost", value: formatKes(recent.cost), sublabel: `Last ${DAYS} days`, icon: Coins, color: "amber" },
    { key: "vehicles", label: "Vehicle screens you can book", value: formatCount(screens("vehicle")), icon: BusFront, color: "violet" },
    { key: "venues", label: "Venue screens you can book", value: formatCount(screens("venue")), icon: Store, color: "violet" },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Your advertising</h1>
          <p className="mt-1 text-sm text-muted-foreground">{viewer.businessName}</p>
        </div>
        {viewer.role !== "manager" && (
          <Link href="/business/campaigns/new" className={buttonVariants({ variant: "brand", size: "lg" })}>New campaign</Link>
        )}
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {stats.map((stat, i) => <StatTile key={stat.key} stat={stat} delayMs={i * 40} />)}
      </div>

      {campaigns.length === 0 ? (
        <section className="rounded-2xl border border-border bg-card p-6">
          <h2 className="text-base font-semibold text-foreground">Put your first ad on screens</h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Upload an ad, choose the routes or places it should reach, and set a budget. You see the people and the cost before you send it.
          </p>
        </section>
      ) : (
        <>
          <DayBars title="Views" noun="est. views" days={days.map((d) => ({ date: d.key, value: d.views }))} total={recent.views} />
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-semibold text-foreground">Campaigns</h2>
              {campaigns.length > 5 && <Link href="/business/campaigns" className="text-sm font-medium text-muted-foreground hover:text-foreground">See all {campaigns.length}</Link>}
            </div>
            <CampaignList campaigns={campaigns.slice(0, 5)} totals={report.campaigns} />
          </section>
        </>
      )}
    </div>
  );
}
