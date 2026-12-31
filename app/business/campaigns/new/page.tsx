import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CampaignBuilder } from "@/components/business/network/campaign-builder";
import { NetworkSetupNeeded } from "@/components/business/network/network-setup-needed";
import { listContentItems } from "@/lib/business/content-queries";
import { getBusinessViewer } from "@/lib/business/viewer";
import { isNetworkReady, listNetworkRooms, networkToday } from "@/lib/network/queries";

export const metadata: Metadata = { title: "New campaign — Business Dashboard" };

export default async function NewCampaignPage() {
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");
  if (viewer.vertical !== "advertiser") redirect("/business/advertisements/campaigns");
  if (viewer.role === "manager") redirect("/business/campaigns");
  if (!(await isNetworkReady())) return <NetworkSetupNeeded />;

  const [rooms, ads] = await Promise.all([listNetworkRooms(), listContentItems(viewer.businessId, { purpose: "ad_creative" })]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">New campaign</h1>
      {rooms.length ? (
        <CampaignBuilder
          rooms={rooms}
          ads={ads.filter((a) => a.status !== "rejected" && a.contentType !== "document")}
          today={networkToday()}
        />
      ) : (
        <p className="max-w-xl text-sm text-muted-foreground">
          No screens can be booked yet. They appear here when a sacco or a venue turns on outside ads.
        </p>
      )}
    </div>
  );
}
