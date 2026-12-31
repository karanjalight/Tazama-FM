import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Clapperboard, Coins, Eye, Users } from "lucide-react";
import { z } from "zod";

import { EstimateInfo } from "@/components/business/advertisements/estimate-info";
import { formatClock, formatCount, formatKes, formatShortDate } from "@/components/business/advertisements/format";
import { HorizontalBars } from "@/components/business/analytics/charts/horizontal-bars";
import { DayBars } from "@/components/business/day-bars";
import { CampaignControls } from "@/components/business/network/campaign-controls";
import { CreativePreview } from "@/components/business/network/creative-preview";
import { NetworkStatusPill } from "@/components/business/network/network-status-pill";
import { StatTile, type StatItem } from "@/components/business/stat-tile";
import { getBusinessViewer } from "@/lib/business/viewer";
import { DAY_LABELS, describeAudience } from "@/lib/network/audience";
import { fillDays, getCampaignsReport, listNetworkCampaigns, sumLedger, type Approval } from "@/lib/network/queries";

export const metadata: Metadata = { title: "Campaign — Business Dashboard" };

const APPROVAL: Record<Approval, string> = { pending: "Waiting", approved: "Approved", declined: "Declined" };
const CARD = "rounded-2xl border border-border bg-card p-5";

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");
  if (viewer.vertical !== "advertiser") redirect("/business/advertisements/campaigns");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [campaign] = await listNetworkCampaigns(viewer.businessId, id);
  if (!campaign) notFound();

  const report = await getCampaignsReport([campaign]);
  const total = sumLedger(report.campaigns);
  const days = fillDays(report.days, 30);
  const byHost = new Map(report.hosts.map((h) => [h.key, h]));
  const running = campaign.stored === "active" || campaign.stored === "paused";
  const over = campaign.status === "Ended" || campaign.status === "Budget used";
  const activeDays = report.days.length;

  const stats: StatItem[] = [
    { key: "plays", label: "Plays", value: formatCount(total.plays), sublabel: "Played to the end", icon: Clapperboard, color: "rose" },
    { key: "views", label: "Est. views", value: formatCount(total.views), sublabel: `Forecast ${formatCount(campaign.estViews)}`, icon: Eye, color: "blue" },
    { key: "reach", label: "Est. people a day", value: formatCount(activeDays ? total.reach / activeDays : 0), sublabel: `Forecast ${formatCount(campaign.estReachPerDay)}`, icon: Users, color: "pink" },
    { key: "cost", label: "Est. cost", value: formatKes(campaign.spent), sublabel: `Budget ${formatKes(campaign.budget)}`, icon: Coins, color: "amber" },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/business/campaigns" className="text-sm font-medium text-muted-foreground hover:text-foreground">Campaigns</Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">{campaign.name}</h1>
          <div className="mt-2"><NetworkStatusPill status={campaign.status} /></div>
        </div>
        {viewer.role !== "manager" && running && !over && <CampaignControls id={campaign.id} paused={campaign.stored === "paused"} />}
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((stat, i) => <StatTile key={stat.key} stat={stat} delayMs={i * 40} />)}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <section className={CARD}>
            <h2 className="text-base font-semibold text-foreground">Where it plays</h2>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2 font-normal">Owner</th>
                  <th className="py-2 text-right font-normal">Screens</th>
                  <th className="py-2 text-right font-normal">Plays</th>
                  <th className="hidden py-2 text-right font-normal sm:table-cell">Est. views</th>
                  <th className="py-2 text-right font-normal">Est. cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border border-t border-border">
                {campaign.hosts.map((h) => {
                  const t = byHost.get(h.id);
                  return (
                    <tr key={h.id}>
                      <td className="py-3 pr-3">
                        <span className="font-medium text-foreground">{h.name}</span>
                        <span className="block text-muted-foreground">{APPROVAL[h.status]}</span>
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums">{formatCount(h.screens)}</td>
                      <td className="py-3 text-right font-mono tabular-nums">{formatCount(t?.plays ?? 0)}</td>
                      <td className="hidden py-3 text-right font-mono tabular-nums sm:table-cell">{formatCount(t?.views ?? 0)}</td>
                      <td className="py-3 text-right font-mono tabular-nums">{formatKes(t?.cost ?? 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
          {total.plays > 0 && (
            <>
              <DayBars title="Views by day" noun="est. views" days={days.map((d) => ({ date: d.key, value: d.views }))} total={sumLedger(days).views} />
              <section className={CARD}>
                <h2 className="mb-4 text-base font-semibold text-foreground">Best hours</h2>
                <HorizontalBars
                  items={[...report.hours]
                    .sort((a, b) => b.views - a.views)
                    .slice(0, 6)
                    .map((h) => ({ id: h.key, name: formatClock(`${h.key}:00`), value: h.views }))}
                  formatValue={(v) => `${formatCount(v)} est. views`}
                />
              </section>
            </>
          )}
        </div>

        <aside className={CARD}>
          <CreativePreview creative={campaign.creative} controls />
          <dl className="mt-5 space-y-4 text-sm">
            <Detail label="Reaching">{describeAudience(campaign.audience)}</Detail>
            <Detail label="Dates">{formatShortDate(campaign.startDate)} – {formatShortDate(campaign.endDate)}</Detail>
            <Detail label="Days">{campaign.days.length === 7 ? "Every day" : campaign.days.map((d) => DAY_LABELS[d]).join(", ")}</Detail>
            <Detail label="Hours">{formatClock(campaign.activeStart)} – {formatClock(campaign.activeEnd)}, every {campaign.frequencyMinutes} minutes</Detail>
          </dl>
          <EstimateInfo className="mt-5" />
        </aside>
      </div>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-foreground">{children}</dd>
    </div>
  );
}
