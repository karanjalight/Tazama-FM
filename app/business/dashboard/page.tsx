import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Clapperboard, Megaphone, MonitorPlay, Users } from "lucide-react";

import { getBusinessViewer } from "@/lib/business/viewer";
import { getBranchCardSummaries } from "@/lib/business/queries";
import { listLocationSummaries, type LocationSummary } from "@/lib/business/locations-queries";
import {
  listDeviceStatusSummaries,
  type DeviceStatusSummary,
} from "@/lib/business/device-queries";
import { listAnnouncements, getAnnouncementTargetOptions } from "@/lib/business/announcement-queries";
import {
  targetSummaryLabel,
  formatAnnouncementTimestamp,
  type Announcement,
  type AnnouncementTargetOptions,
} from "@/lib/business/announcement-types";
import type { BranchCardSummary, BusinessViewer } from "@/lib/business/types";
import type { RoomTrack } from "@/lib/rooms/types";
import { computeAdAnalytics, computeLiveAdStatus, type AdAnalytics, type LiveAdStatus } from "@/lib/business/ad-analytics";
import { loadAdContext } from "@/lib/business/ad-context";
import { formatCount, formatKes } from "@/components/business/advertisements/format";
import { DayChart } from "@/components/business/day-chart";
import { HeroPanel, heroButton } from "@/components/business/visual/hero-panel";
import { NowPlayingBar } from "@/components/business/visual/now-playing-bar";
import { Equalizer } from "@/components/brand/equalizer";
import { Cover } from "@/components/cover";
import { getChecklistCounts } from "@/lib/business/onboarding-queries";
import { buildChecklist, isChecklistComplete, isChecklistVisible } from "@/lib/business/onboarding-checklist";
import { GettingStartedCard } from "@/components/business/tour/getting-started-card";
import { ChecklistCompletionRecorder } from "@/components/business/tour/checklist-completion-recorder";
import { StatTile, type StatItem } from "@/components/business/stat-tile";
import { LocationsPanel, type DashboardLocation } from "@/components/business/dashboard/locations-panel";
import {
  NowPlayingPanel,
  type DashboardNowPlayingEntry,
} from "@/components/business/dashboard/now-playing-panel";
import { QuickActions } from "@/components/business/dashboard/quick-actions";
import {
  AnnouncementsPanel,
  type DashboardAnnouncementEntry,
} from "@/components/business/dashboard/announcements-panel";
import {
  ScreenStatusDonut,
  type DashboardOfflineScreen,
  type DashboardScreenStatus,
} from "@/components/business/dashboard/screen-status-donut";
import { PromoBanner } from "@/components/business/dashboard/promo-banner";
import { AdvertiserDashboard } from "@/components/business/network/advertiser-dashboard";
import { PendingAdsNotice } from "@/components/business/network/pending-ads-notice";
import { TransportDashboard } from "@/components/business/transport/transport-dashboard";

export const metadata: Metadata = { title: "Business Dashboard" };

/** Every number here is real. Ad revenue is estimated from counted plays
 * (lib/business/ad-estimates.ts) and labelled so. */
export default async function BusinessDashboardPage() {
  const viewer = await getBusinessViewer();
  if (!viewer) redirect("/login");
  if (viewer.vertical === "transport") return <TransportDashboard viewer={viewer} />;
  if (viewer.vertical === "advertiser") return <AdvertiserDashboard viewer={viewer} />;

  // Owners/admins get the getting-started checklist; managers join an already-set-up business.
  const checklistEligible = viewer.role !== "manager" && !viewer.checklistDismissedAt;

  const [locations, branchSummaries, announcements, targetOptions, checklistCounts, { ads, live }] = await Promise.all([
    listLocationSummaries(viewer.businessId),
    getBranchCardSummaries(viewer.businessId),
    listAnnouncements(viewer.businessId),
    getAnnouncementTargetOptions(viewer),
    checklistEligible ? getChecklistCounts(viewer.businessId) : Promise.resolve(null),
    loadAdActivity(viewer),
  ]);

  const devices = await listDeviceStatusSummaries(locations.map((l) => l.id));

  // Both the stat tiles and the Locations panel derive their online/offline/
  // pending counts from this same per-branch device breakdown as the Screen
  // Status donut — a device that never connected is "Pending" everywhere on
  // this page, not "Offline" in one panel and "Pending" in another.
  const { status, offlineScreens } = buildScreenStatus(locations, devices);
  const dashboardLocations = buildDashboardLocations(locations, devices);

  const stats = buildDashboardStats(status, branchSummaries, announcements, ads, live);
  const nowPlayingEntries = buildNowPlayingEntries(branchSummaries);
  const announcementEntries = buildAnnouncementEntries(announcements, targetOptions);
  const defaultBranchSlug = locations[0]?.slug ?? null;

  const checklistItems = checklistCounts ? buildChecklist(checklistCounts, { defaultBranchSlug }) : [];
  const showChecklist = checklistCounts !== null && isChecklistVisible(checklistItems, viewer.checklistDismissedAt ?? null);
  // Once everything is done, retire the checklist so later loads skip its queries.
  const recordChecklistComplete = checklistCounts !== null && isChecklistComplete(checklistCounts);

  const playing = nowPlayingEntries.filter((e) => e.isPlaying && e.track);
  const lead = playing[0];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <HeroPanel
          eyebrow={viewer.businessName}
          title="Welcome back"
          text={
            status.total
              ? `${status.online} of ${status.total} ${status.total === 1 ? "screen" : "screens"} online across ${locations.length} ${locations.length === 1 ? "location" : "locations"}.`
              : "Connect your first screen to start playing music and showing content."
          }
          action={
            defaultBranchSlug ? (
              <Link href={`/business/branches/${defaultBranchSlug}/screens-devices`} className={heroButton}>Add screen</Link>
            ) : (
              <Link href="/business/branches" className={heroButton}>Your locations</Link>
            )
          }
          meta={playing.length > 0 && <><Equalizer bars={4} barClassName="bg-white" />Music on in {playing.length} {playing.length === 1 ? "location" : "locations"}</>}
          art={<CoverStack lead={lead?.track ?? null} />}
        />
        <DayChart title="Ad plays" noun="ad plays" days={ads.daily.map((d) => ({ date: d.date, value: d.plays }))} total={ads.totals.plays} />
      </div>

      {viewer.role !== "manager" && <PendingAdsNotice businessId={viewer.businessId} />}
      {showChecklist && <GettingStartedCard items={checklistItems} />}
      {recordChecklistComplete && <ChecklistCompletionRecorder />}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map((stat, i) => (
          <StatTile key={stat.key} stat={stat} delayMs={i * 40} />
        ))}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="space-y-6">
          <LocationsPanel locations={dashboardLocations} />
          {/* One song is already in the bar below. */}
          {playing.length !== 1 && <NowPlayingPanel entries={nowPlayingEntries} />}
          <AnnouncementsPanel announcements={announcementEntries} />
        </div>
        <div className="space-y-6">
          <QuickActions defaultBranchSlug={defaultBranchSlug} />
          <ScreenStatusDonut status={status} offlineScreens={offlineScreens} />
        </div>
      </div>

      {viewer.role !== "manager" && <PromoBanner />}

      {lead?.track && (
        <NowPlayingBar track={lead.track} place={lead.branchName} others={playing.length - 1} href="/business/branches" />
      )}
    </div>
  );
}

async function loadAdActivity(viewer: BusinessViewer) {
  const ctx = await loadAdContext(viewer);
  const [ads, live] = await Promise.all([computeAdAnalytics(ctx, { range: "Last 30 days" }), computeLiveAdStatus(ctx)]);
  return { ads, live };
}

/** Fanned covers for the hero, led by the song that's on. */
function CoverStack({ lead }: { lead: RoomTrack | null }) {
  const card = "absolute top-1/2 rounded-3xl shadow-[0_24px_50px_rgb(0_0_0/0.4)]";
  return (
    <>
      <Cover src="/home/cover-golden-hour.webp" title="" sizes="240px" className={`${card} right-[4%] w-36 -translate-y-1/2 rotate-12 @2xl:w-[46%]`} />
      <Cover src="/home/cover-weekend-mix.webp" title="" sizes="260px" className={`${card} right-[22%] w-40 -translate-y-1/2 rotate-3 @2xl:w-[50%]`} />
      <Cover src={lead ? (lead.thumbnailUrl ?? undefined) : "/home/cover-lunch-rush.webp"} title={lead?.title ?? ""} sizes="300px" className={`${card} right-[42%] w-44 -translate-y-1/2 -rotate-6 @2xl:w-[54%]`} />
    </>
  );
}

function isSameCalendarDay(iso: string, now: Date): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function formatSince(iso: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  if (hours < 24) return remMinutes ? `${hours}h ${remMinutes}m ago` : `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function buildDashboardStats(
  screenStatus: DashboardScreenStatus,
  branchSummaries: BranchCardSummary[],
  announcements: Announcement[],
  ads: AdAnalytics,
  live: LiveAdStatus,
): StatItem[] {
  const now = new Date();
  const sentToday = announcements.filter((a) => a.status === "sent" && a.sentAt && isSameCalendarDay(a.sentAt, now)).length;
  const guests = branchSummaries.reduce((sum, s) => sum + s.liveVisitorCount, 0);
  const notOn = [
    screenStatus.offline > 0 && `${screenStatus.offline} offline`,
    screenStatus.pending > 0 && `${screenStatus.pending} not connected yet`,
  ].filter(Boolean);

  return [
    { key: "screens", label: "Screens online", value: `${screenStatus.online}/${screenStatus.total}`, sublabel: notOn.join(", ") || (screenStatus.total ? "All online" : "No screens yet"), icon: MonitorPlay, color: "emerald" },
    { key: "users", label: "Guests connected", value: formatCount(guests), sublabel: "Right now", icon: Users, color: "blue" },
    { key: "adPlays", label: "Ad plays today", value: formatCount(live.totalPlaysToday), sublabel: `${formatKes(ads.totals.revenue)} est. in 30 days`, icon: Clapperboard, color: "violet" },
    { key: "announcements", label: "Announcements", value: formatCount(sentToday), sublabel: "Sent today", icon: Megaphone, color: "amber" },
  ];
}

function buildDashboardLocations(
  locations: LocationSummary[],
  devices: DeviceStatusSummary[],
): DashboardLocation[] {
  const devicesByBranch = new Map<string, DeviceStatusSummary[]>();
  for (const d of devices) {
    const list = devicesByBranch.get(d.branchId) ?? [];
    list.push(d);
    devicesByBranch.set(d.branchId, list);
  }

  return locations.map((location) => {
    const branchDevices = devicesByBranch.get(location.id) ?? [];
    const roomsById = new Map<string, DashboardLocation["rooms"][number]>();
    let online = 0;
    let offline = 0;
    let pending = 0;
    for (const device of branchDevices) {
      if (device.status === "online") online += 1;
      else if (device.status === "offline") offline += 1;
      else pending += 1;

      if (!device.roomId) continue;
      const room = roomsById.get(device.roomId) ?? {
        id: device.roomId,
        name: device.roomName ?? "Unassigned",
        devices: [],
      };
      room.devices.push({
        id: device.id,
        name: device.name,
        kind: device.kind,
        status: device.status,
      });
      roomsById.set(device.roomId, room);
    }
    return {
      id: location.id,
      name: location.name,
      roomCount: location.rooms,
      screenCount: location.screens,
      online,
      offline,
      pending,
      rooms: [...roomsById.values()],
    };
  });
}

function buildScreenStatus(
  locations: LocationSummary[],
  devices: DeviceStatusSummary[],
): { status: DashboardScreenStatus; offlineScreens: DashboardOfflineScreen[] } {
  const locationNameById = new Map(locations.map((l) => [l.id, l.name]));

  const status: DashboardScreenStatus = { total: devices.length, online: 0, offline: 0, pending: 0 };
  for (const d of devices) status[d.status] += 1;

  const offlineScreens = devices
    .filter((d): d is DeviceStatusSummary & { lastSeenAt: string } => d.status === "offline" && d.lastSeenAt !== null)
    .sort((a, b) => new Date(a.lastSeenAt).getTime() - new Date(b.lastSeenAt).getTime())
    .slice(0, 5)
    .map((d) => ({
      name: d.name,
      location: locationNameById.get(d.branchId) ?? "Unknown",
      since: formatSince(d.lastSeenAt),
    }));

  return { status, offlineScreens };
}

function buildNowPlayingEntries(branchSummaries: BranchCardSummary[]): DashboardNowPlayingEntry[] {
  return branchSummaries.map((s) => ({
    branchId: s.branch.id,
    branchName: s.branch.name,
    track: s.nowPlaying,
    isPlaying: s.isPlaying,
  }));
}

function buildAnnouncementEntries(
  announcements: Announcement[],
  targetOptions: AnnouncementTargetOptions,
): DashboardAnnouncementEntry[] {
  return announcements.slice(0, 4).map((a) => ({
    id: a.id,
    title: a.title,
    meta: `${a.category} · ${targetSummaryLabel(a.target, targetOptions)}`,
    time: formatAnnouncementTimestamp(a),
  }));
}
