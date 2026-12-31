import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Clapperboard, Coins, Eye } from "lucide-react";

import { EstimateInfo } from "@/components/business/advertisements/estimate-info";
import { formatCount, formatKes } from "@/components/business/advertisements/format";
import { DayBars } from "@/components/business/day-bars";
import { NetworkSetupNeeded } from "@/components/business/network/network-setup-needed";
import { DecidedAds, HostSettingsForm, PendingAds } from "@/components/business/network/outside-ads-workspace";
import { StatTile, type StatItem } from "@/components/business/stat-tile";
import { DEFAULT_AD_CPM_KES } from "@/lib/business/ad-estimates";
import { getBusinessViewer } from "@/lib/business/viewer";
import { getHostNetwork, isNetworkReady } from "@/lib/network/queries";

export const metadata: Metadata = { title: "Outside ads — Business Dashboard" };

/** A sacco's or venue's side of the ad network: switch it on, set a price,
 * approve ads, see what they earn. */
export default async function OutsideAdsPage() {
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");
  if (viewer.vertical === "advertiser") redirect("/business/campaigns");
  if (!(await isNetworkReady())) return <NetworkSetupNeeded />;

  const network = await getHostNetwork(viewer.businessId);
  const canEdit = viewer.role !== "manager";
  const over = (status: string) => status === "Ended" || status === "Budget used";
  const pending = network.requests.filter((r) => r.approval === "pending" && !over(r.status));
  const decided = network.requests.filter((r) => r.approval !== "pending");
  const stats: StatItem[] = [
    { key: "earned", label: "Est. earned", value: formatKes(network.last30.cost), sublabel: `${formatKes(network.allTime.cost)} all time`, icon: Coins, color: "amber" },
    { key: "plays", label: "Plays", value: formatCount(network.last30.plays), sublabel: "Last 30 days", icon: Clapperboard, color: "rose" },
    { key: "views", label: "Est. views", value: formatCount(network.last30.views), sublabel: "Last 30 days", icon: Eye, color: "blue" },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Outside ads</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Other brands pay to play on your screens. You choose which ones.</p>
        </div>
        <EstimateInfo />
      </header>
      <HostSettingsForm settings={network.settings} defaultCpm={DEFAULT_AD_CPM_KES} bookable={network.bookable} canEdit={canEdit} />
      {pending.length > 0 && <PendingAds requests={pending} canEdit={canEdit} />}
      {network.requests.length > 0 && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
          {stats.map((stat, i) => <StatTile key={stat.key} stat={stat} delayMs={i * 40} />)}
        </div>
      )}
      {network.allTime.plays > 0 && (
        <DayBars title="Earnings by day" noun="KES est." days={network.days.map((d) => ({ date: d.key, value: d.cost }))} total={network.last30.cost} />
      )}
      {decided.length > 0 && <DecidedAds requests={decided} canEdit={canEdit} />}
    </div>
  );
}
