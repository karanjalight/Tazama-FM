import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CampaignList } from "@/components/business/network/campaign-list";
import { NetworkSetupNeeded } from "@/components/business/network/network-setup-needed";
import { buttonVariants } from "@/components/ui/button";
import { getBusinessViewer } from "@/lib/business/viewer";
import { getCampaignsReport, isNetworkReady, listNetworkCampaigns } from "@/lib/network/queries";

export const metadata: Metadata = { title: "Campaigns — Business Dashboard" };

export default async function CampaignsPage() {
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");
  if (viewer.vertical !== "advertiser") redirect("/business/advertisements/campaigns");
  if (!(await isNetworkReady())) return <NetworkSetupNeeded />;

  const campaigns = await listNetworkCampaigns(viewer.businessId);
  const report = await getCampaignsReport(campaigns);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Campaigns</h1>
        {viewer.role !== "manager" && (
          <Link href="/business/campaigns/new" className={buttonVariants({ variant: "brand", size: "lg" })}>New campaign</Link>
        )}
      </header>
      {campaigns.length ? (
        <CampaignList campaigns={campaigns} totals={report.campaigns} />
      ) : (
        <p className="text-sm text-muted-foreground">No campaigns yet.</p>
      )}
    </div>
  );
}
