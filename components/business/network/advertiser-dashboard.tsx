import Link from "next/link";
import { Clapperboard, Coins, Eye, MonitorPlay } from "lucide-react";

import { formatCount, formatKes } from "@/components/business/advertisements/format";
import { DayChart } from "@/components/business/day-chart";
import { CampaignTiles } from "@/components/business/network/campaign-tiles";
import { CreativePreview } from "@/components/business/network/creative-preview";
import { NetworkSetupNeeded } from "@/components/business/network/network-setup-needed";
import { StatTile, type StatItem } from "@/components/business/stat-tile";
import { HeroPanel, heroButton } from "@/components/business/visual/hero-panel";
import { MatatuArt, heroMatatu } from "@/components/business/visual/matatu-art";
import { ScreenArt } from "@/components/business/visual/screen-art";
import { cn } from "@/lib/utils";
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

  const live = campaigns.filter((c) => c.status === "Live");
  // Lead with an ad that's running, then the newest one that has a picture.
  const featured = live.find((c) => c.creative?.url) ?? campaigns.find((c) => c.creative?.url);
  const bookable = screens("vehicle") + screens("venue");

  const stats: StatItem[] = [
    { key: "plays", label: "Plays", value: formatCount(recent.plays), sublabel: `Last ${DAYS} days`, icon: Clapperboard, color: "violet" },
    { key: "views", label: "Est. views", value: formatCount(recent.views), sublabel: `Last ${DAYS} days`, icon: Eye, color: "blue" },
    { key: "spend", label: "Est. cost", value: formatKes(recent.cost), sublabel: `Last ${DAYS} days`, icon: Coins, color: "amber" },
    { key: "screens", label: "Screens you can book", value: formatCount(bookable), sublabel: `${formatCount(screens("vehicle"))} in vehicles, ${formatCount(screens("venue"))} in venues`, icon: MonitorPlay, color: "emerald" },
  ];

  return (
    <div className="space-y-6">
      <div className={cn("grid gap-6", campaigns.length > 0 && "xl:grid-cols-[minmax(0,1fr)_23rem]")}>
        <HeroPanel
          eyebrow={viewer.businessName}
          title="Your advertising"
          text={
            campaigns.length
              ? live.length
                ? `${formatCount(live.length)} live ${live.length === 1 ? "campaign" : "campaigns"} on screens in vehicles and venues.`
                : "Nothing is live right now."
              : "Upload an ad, choose the routes or places it should reach, and set a budget. You see the people and the cost before you send it."
          }
          action={viewer.role !== "manager" && <Link href="/business/campaigns/new" className={heroButton}>New campaign</Link>}
          meta={waiting > 0 && `${formatCount(waiting)} waiting for approval`}
          art={
            featured ? (
              <ScreenArt className="absolute top-1/2 left-1/2 w-[78%] max-w-md -translate-1/2 @2xl:left-[46%] @2xl:w-[92%] @2xl:max-w-none">
                <CreativePreview creative={featured.creative} className="size-full rounded-none border-0" />
              </ScreenArt>
            ) : (
              <MatatuArt code="AD" className={heroMatatu} />
            )
          }
        />
        {campaigns.length > 0 && (
          <DayChart title="Views" noun="est. views" days={days.map((d) => ({ date: d.key, value: d.views }))} total={recent.views} />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map((stat, i) => <StatTile key={stat.key} stat={stat} delayMs={i * 40} />)}
      </div>

      {campaigns.length > 0 && (
        <section className="pt-2">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-xl font-bold tracking-tight text-foreground">Campaigns</h2>
            <Link href="/business/campaigns" className="text-sm font-medium text-muted-foreground hover:text-foreground">See all {campaigns.length}</Link>
          </div>
          <CampaignTiles campaigns={campaigns.slice(0, 6)} totals={report.campaigns} />
        </section>
      )}
    </div>
  );
}
