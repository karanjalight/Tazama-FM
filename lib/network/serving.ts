/**
 * The ad network's part of live serving: which outside campaigns a screen may
 * air, which screens an airing covers, and charging a completed play. Called by
 * lib/business/ad-resolver.ts and ad-serving.ts. SERVER ONLY.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { estimateAiringInRoom } from "@/lib/business/ad-estimates";
import { localDateParts, type LocalDateParts } from "@/lib/business/ad-scheduling";
import { isOnPace } from "@/lib/network/audience";

interface PacingRow {
  campaign_id: string;
  days: number[];
  spent: number;
  spent_today: number;
  spent_on: string | null;
  campaign: { budget_amount: number | null; end_date: string | null; active_start_time: string | null; active_end_time: string | null };
}

/** Outside campaigns this screen's owner has approved, that run on this weekday
 * and aren't ahead of their budget. Read on every tick, so declining or
 * switching off is immediate. */
export async function approvedCampaignsFor(
  admin: SupabaseClient,
  screen: { deviceId: string; businessId: string; local: LocalDateParts },
): Promise<string[]> {
  const { data: booked } = await admin
    .from("network_bookings")
    .select("campaign_id")
    .eq("device_id", screen.deviceId)
    .eq("host_business_id", screen.businessId);
  const ids = ((booked ?? []) as { campaign_id: string }[]).map((b) => b.campaign_id);
  if (!ids.length) return [];

  const [host, approved, running] = await Promise.all([
    admin.from("ad_network_hosts").select("enabled").eq("business_id", screen.businessId).maybeSingle(),
    admin
      .from("network_dispatches")
      .select("campaign_id")
      .eq("host_business_id", screen.businessId)
      .eq("status", "approved")
      .in("campaign_id", ids),
    admin
      .from("network_campaigns")
      .select("campaign_id, days, spent, spent_today, spent_on, campaign:campaigns!inner(budget_amount, end_date, active_start_time, active_end_time)")
      .eq("campaign.status", "active")
      .in("campaign_id", ids),
  ]);
  if (!(host.data as { enabled: boolean } | null)?.enabled) return [];
  const { isoDate, weekday, msSinceMidnight } = screen.local;
  const today = new Set(
    ((running.data ?? []) as unknown as PacingRow[])
      .filter(
        (r) =>
          r.days.includes(weekday) &&
          isOnPace(
            {
              budget: r.campaign.budget_amount,
              spent: r.spent,
              spentToday: r.spent_on === isoDate ? r.spent_today : 0,
              endDate: r.campaign.end_date,
              days: r.days,
              activeStart: r.campaign.active_start_time,
              activeEnd: r.campaign.active_end_time,
            },
            { isoDate, minutes: msSinceMidnight / 60_000 },
          ),
      )
      .map((r) => r.campaign_id),
  );
  return ((approved.data ?? []) as { campaign_id: string }[]).map((r) => r.campaign_id).filter((id) => today.has(id));
}

/** The screens booked for a campaign at one host. */
export async function bookedScreenIds(admin: SupabaseClient, campaignId: string, hostId: string): Promise<Set<string>> {
  const { data } = await admin
    .from("network_bookings")
    .select("device_id")
    .eq("campaign_id", campaignId)
    .eq("host_business_id", hostId);
  return new Set(((data ?? []) as { device_id: string }[]).map((d) => d.device_id));
}

/** Rooms where every screen is booked. Those take the whole room over, so a
 * video plays with its own sound instead of on top of the music. */
export function fullyBookedRooms(screens: { id: string; roomId: string | null }[], booked: Set<string>): Set<string> {
  const rooms = new Map<string, boolean>();
  for (const s of screens) if (s.roomId) rooms.set(s.roomId, (rooms.get(s.roomId) ?? true) && booked.has(s.id));
  return new Set([...rooms].filter(([, all]) => all).map(([id]) => id));
}

/** Of the slot that must have gone by before a play counts as shown. */
const MIN_SHOWN = 0.75;

/** Adds a completed play to the ledger. Does nothing for a business's own ads. */
export async function chargeNetworkPlay(
  admin: SupabaseClient,
  play: {
    breakId: string;
    campaignId: string;
    startedAt: string;
    endsAt: string;
    deviceId: string;
    roomId: string;
    branchId: string;
    hostId: string;
    timezone: string;
  },
): Promise<void> {
  const { data: booking } = await admin
    .from("network_bookings")
    .select("cpm")
    .eq("campaign_id", play.campaignId)
    .eq("device_id", play.deviceId)
    .eq("host_business_id", play.hostId)
    .maybeSingle();
  if (!booking) return;

  const started = Date.parse(play.startedAt);
  if (Date.now() - started < (Date.parse(play.endsAt) - started) * MIN_SHOWN) return;

  const [{ data: room }, { data: campaign }, { data: branch }] = await Promise.all([
    admin.from("rooms").select("capacity, room_type").eq("id", play.roomId).maybeSingle(),
    admin.from("campaigns").select("frequency").eq("id", play.campaignId).maybeSingle(),
    admin.from("branches").select("room_id").eq("id", play.branchId).maybeSingle(),
  ]);
  const { data: screens } = await admin
    .from("branch_devices")
    .select("room_id")
    .eq("branch_id", play.branchId)
    .eq("device_kind", "screen");
  const defaultRoom = (branch as { room_id: string | null } | null)?.room_id;
  const inRoom = ((screens ?? []) as { room_id: string | null }[]).filter((s) => (s.room_id ?? defaultRoom) === play.roomId).length;

  const local = localDateParts(play.timezone, new Date(started));
  const r = room as { capacity: number | null; room_type: string | null } | null;
  const estimate = estimateAiringInRoom({
    room: { capacity: r?.capacity ?? null, roomType: r?.room_type ?? null, pairedScreens: inRoom },
    hour: local.hour,
    weekday: local.weekday,
    screensShown: 1,
    frequencyMinutes: Number((campaign as { frequency: string | null } | null)?.frequency) || null,
    cpm: Number((booking as { cpm: number }).cpm),
  });
  const { error } = await admin.rpc("record_network_play", {
    p_campaign: play.campaignId,
    p_host: play.hostId,
    p_break: play.breakId,
    p_device: play.deviceId,
    p_branch: play.branchId,
    p_played_at: play.startedAt,
    p_views: estimate.views,
    p_reach: estimate.reach,
    p_cost: estimate.revenue,
  });
  if (error) console.error("chargeNetworkPlay failed", error);
}
