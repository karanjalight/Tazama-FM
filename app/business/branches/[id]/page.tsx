import type { Metadata } from "next";
import { redirect, notFound } from "next/navigation";

import { getBusinessViewer, canActOnBranch } from "@/lib/business/viewer";
import { getBranchByIdOrSlug, isOnline, getRoomVolume, listBranchDevices } from "@/lib/business/queries";
import { getRoomBySlug, getRoomQueue, getRoomPlayback } from "@/lib/rooms/queries";
import { getOrigin } from "@/lib/origin";
import { roomUrl } from "@/lib/rooms/slug";
import { BranchDetail } from "@/components/business/branch-detail";
import { BranchQueuePanel } from "@/components/business/branch-queue-panel";
import { BranchShareCard } from "@/components/business/branch-share-card";

export const metadata: Metadata = { title: "Branch — Business Dashboard" };

export default async function BranchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");
  if (viewer.vertical === "advertiser") redirect("/business/dashboard");
  if (viewer.vertical === "transport") redirect(`/business/fleet/${id}`);

  const branch = await getBranchByIdOrSlug(viewer.businessId, id);
  if (!branch) notFound();
  if (!canActOnBranch(viewer, branch.id)) notFound();

  const room = await getRoomBySlug(branch.slug);
  const [queue, playback, volume, origin, devices] = await Promise.all([
    room ? getRoomQueue(room.id, null) : Promise.resolve([]),
    room ? getRoomPlayback(room.id) : Promise.resolve(null),
    room ? getRoomVolume(room.id) : Promise.resolve(80),
    getOrigin(),
    listBranchDevices(branch.id),
  ]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          {branch.name}
        </h1>
      </header>
      <BranchDetail
        branch={branch}
        genres={room?.genres ?? []}
        devices={devices}
        canManage={viewer.role === "owner" || viewer.role === "admin"}
      />
      {branch.devicePairedAt && room && (
        <BranchQueuePanel
          branchId={branch.id}
          branchSlug={branch.slug}
          roomId={room.id}
          initialTrack={playback?.track ?? null}
          initialIsPlaying={playback?.isPlaying ?? false}
          initialVolume={volume}
          initialOnline={isOnline(branch.deviceLastSeenAt)}
          initialQueue={queue}
        />
      )}
      <BranchShareCard roomUrl={roomUrl(origin, branch.slug)} />
    </div>
  );
}
