import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { BranchShareCard } from "@/components/business/branch-share-card";
import { DayChart } from "@/components/business/day-chart";
import { TopGenres } from "@/components/business/transport/top-genres";
import { VehicleScreens, VehicleSettings, VehicleSound } from "@/components/business/transport/vehicle-controls";
import { HeroPanel } from "@/components/business/visual/hero-panel";
import { MatatuArt, heroMatatu } from "@/components/business/visual/matatu-art";
import { listBranchDevicesDetailed } from "@/lib/business/device-queries";
import { getRoomVolume } from "@/lib/business/queries";
import { getBusinessViewer } from "@/lib/business/viewer";
import { getOrigin } from "@/lib/origin";
import { getRoomBySlug } from "@/lib/rooms/queries";
import { countOnBoard, getPassengerStats, getVehicle, listRoutes } from "@/lib/transport/queries";

export const metadata: Metadata = { title: "Vehicle — Business Dashboard" };

const DAYS = 14;

export default async function VehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");
  const found = await getVehicle(viewer, (await params).id);
  if (!found) notFound();
  const { vehicle, branch } = found;

  const [devices, room, volume, routes, stats, onBoard, origin] = await Promise.all([
    listBranchDevicesDetailed(branch.id),
    getRoomBySlug(branch.slug),
    getRoomVolume(branch.roomId),
    listRoutes(viewer.businessId),
    getPassengerStats([branch.id], DAYS),
    countOnBoard([branch.id]),
    getOrigin(),
  ]);
  const pairSlug = devices.find((d) => d.slug)?.slug;
  const riders = onBoard.get(branch.id) ?? 0;

  return (
    <div className="space-y-6">
      <HeroPanel
        eyebrow={vehicle.route ? `Route ${vehicle.route.code}` : "No route"}
        title={vehicle.name}
        text={[vehicle.route && `${vehicle.route.origin} – ${vehicle.route.destination}`, vehicle.vehicleType, `${vehicle.seats} seats`].filter(Boolean).join(", ")}
        meta={`${riders} ${riders === 1 ? "passenger" : "passengers"} connected now`}
        art={<MatatuArt code={vehicle.route?.code} className={heroMatatu} />}
      />

      {pairSlug && (
        <BranchShareCard
          roomUrl={`${origin}/pair/${pairSlug}`}
          title="Let passengers choose the music"
          hint="The screen shows this code too. Print it for the seat backs. No account needed."
        />
      )}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <VehicleScreens vehicle={vehicle} roomId={branch.roomId} devices={devices} />
          <DayChart
            title="Passengers connected"
            noun="passengers"
            days={stats.days.map((d) => ({ date: d.date, value: d.passengers }))}
            total={stats.total}
          />
        </div>
        <div className="space-y-6">
          <VehicleSound branchId={branch.id} genres={room?.genres ?? []} volume={volume} />
          <TopGenres genres={stats.genres} days={DAYS} />
        </div>
      </div>
      {viewer.role !== "manager" && <VehicleSettings vehicle={vehicle} routes={routes} />}
    </div>
  );
}
