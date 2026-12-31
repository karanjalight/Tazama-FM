/**
 * Reads for both sides of the ad network: advertisers (their campaigns) and
 * hosts (saccos and venues whose screens carry them). SERVER ONLY. These rows
 * span two businesses, so every function takes the business it answers for.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_AD_CPM_KES } from "@/lib/business/ad-estimates";
import { localDateParts } from "@/lib/business/ad-scheduling";
import { getContentPublicUrl } from "@/lib/business/content-storage";
import type { ContentType } from "@/lib/business/content-queries";
import { networkStatus, routeKey, type Audience, type NetworkRoom, type NetworkStatus } from "@/lib/network/audience";

export const NETWORK_SCHEMA_HINT = "Run supabase/business-ad-network.sql in the Supabase SQL editor to enable this.";
export const NETWORK_TIMEZONE = "Africa/Nairobi";

export type Approval = "pending" | "approved" | "declined";
export const networkToday = (now: Date = new Date()) => localDateParts(NETWORK_TIMEZONE, now).isoDate;

/** Whether business-ad-network.sql has been applied. */
export async function isNetworkReady(): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const { error } = await admin.from("ad_network_hosts").select("business_id").limit(1);
  return !error;
}

/** A campaign sold across businesses. Its creative, targets and price were
 * agreed with other owners, so the ordinary campaign actions must refuse it. */
export async function isNetworkCampaign(admin: SupabaseClient, campaignId: string): Promise<boolean> {
  const { data } = await admin.from("network_campaigns").select("campaign_id").eq("campaign_id", campaignId).maybeSingle();
  return !!data;
}

// ── Screens that can be booked ───────────────────────────────────────────

interface InventoryRow {
  device_id: string;
  room_id: string;
  host_id: string;
  host_name: string;
  industry: string | null;
  is_vehicle: boolean;
  city: string | null;
  route_code: string | null;
  route_origin: string | null;
  route_destination: string | null;
  capacity: number | null;
  room_type: string | null;
  room_screens: number;
  cpm: number | null;
}

/** A bookable room with the screens in it. Device ids stay on the server. */
export interface BookableRoom extends NetworkRoom {
  devices: { id: string; cpm: number }[];
}

// ponytail: loads every bookable screen and matches in memory. Fine for a few
// thousand; move the matching into network_inventory() beyond that.
export async function listBookableRooms(): Promise<BookableRoom[]> {
  const admin = createAdminClient();
  if (!admin) return [];
  const { data, error } = await admin.rpc("network_inventory");
  if (error) {
    console.error("listBookableRooms failed", error);
    return [];
  }
  const rooms = new Map<string, BookableRoom>();
  for (const row of (data ?? []) as InventoryRow[]) {
    const room = rooms.get(row.room_id) ?? {
      hostId: row.host_id,
      hostName: row.host_name,
      kind: row.is_vehicle ? ("vehicle" as const) : ("venue" as const),
      industry: row.industry ?? "Other",
      city: row.city,
      route:
        row.route_code && row.route_origin && row.route_destination
          ? {
              key: routeKey(row.route_code, row.route_origin, row.route_destination),
              label: `${row.route_code} ${row.route_origin} – ${row.route_destination}`,
            }
          : null,
      capacity: row.capacity,
      roomType: row.room_type,
      pairedScreens: row.room_screens,
      cpms: [],
      devices: [],
    };
    const cpm = row.cpm ?? DEFAULT_AD_CPM_KES;
    room.cpms.push(cpm);
    room.devices.push({ id: row.device_id, cpm });
    rooms.set(row.room_id, room);
  }
  return [...rooms.values()];
}

/** What the campaign builder gets: the same rooms, without device ids. */
export async function listNetworkRooms(): Promise<NetworkRoom[]> {
  return (await listBookableRooms()).map(({ devices, ...room }) => {
    void devices;
    return room;
  });
}

// ── Ledger ───────────────────────────────────────────────────────────────

export interface LedgerTotals {
  plays: number;
  views: number;
  reach: number;
  cost: number;
}
export type LedgerRow = LedgerTotals & { key: string };
export interface NetworkReport {
  campaigns: LedgerRow[];
  hosts: LedgerRow[];
  days: LedgerRow[];
  hours: LedgerRow[];
}

const EMPTY_REPORT: NetworkReport = { campaigns: [], hosts: [], days: [], hours: [] };

async function getReport(filter: { campaignIds?: string[]; hostId?: string; from?: Date }): Promise<NetworkReport> {
  const admin = createAdminClient();
  if (!admin || (!filter.hostId && !filter.campaignIds?.length)) return EMPTY_REPORT;
  const { data, error } = await admin.rpc("network_report", {
    p_campaigns: filter.campaignIds ?? null,
    p_host: filter.hostId ?? null,
    p_from: filter.from?.toISOString() ?? null,
  });
  if (error) console.error("network report failed", error);
  return (data as NetworkReport | null) ?? EMPTY_REPORT;
}

export function sumLedger(rows: LedgerRow[]): LedgerTotals {
  return rows.reduce<LedgerTotals>(
    (t, r) => ({ plays: t.plays + r.plays, views: t.views + r.views, reach: t.reach + r.reach, cost: t.cost + r.cost }),
    { plays: 0, views: 0, reach: 0, cost: 0 },
  );
}

/** The last `count` days ending today, zero-filled. */
export function fillDays(rows: LedgerRow[], count: number, now: Date = new Date()): LedgerRow[] {
  const byDay = new Map(rows.map((r) => [r.key, r]));
  const end = Date.parse(`${networkToday(now)}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => {
    const key = new Date(end - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return byDay.get(key) ?? { key, plays: 0, views: 0, reach: 0, cost: 0 };
  });
}

// ── Campaigns ────────────────────────────────────────────────────────────

export interface NetworkCreative {
  title: string;
  contentType: ContentType;
  url: string | null;
}

export interface NetworkCampaign {
  id: string;
  name: string;
  brand: string;
  /** Stored status: active, paused or completed. */
  stored: string;
  status: NetworkStatus;
  creative: NetworkCreative | null;
  audience: Audience;
  days: number[];
  startDate: string;
  endDate: string;
  activeStart: string;
  activeEnd: string;
  frequencyMinutes: number;
  budget: number;
  spent: number;
  estViews: number;
  estReachPerDay: number;
  estCost: number;
  hosts: { id: string; name: string; industry: string; status: Approval; screens: number }[];
  screens: number;
  createdAt: string;
}

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

const CAMPAIGN_FIELDS =
  "id, name, advertiser_name, status, frequency, budget_amount, start_date, end_date, active_start_time, active_end_time, created_at, " +
  "creative:content_items!creative_id(title, content_type, storage_path)";

interface CampaignFields {
  id: string;
  name: string;
  advertiser_name: string | null;
  status: string;
  frequency: string | null;
  budget_amount: number | null;
  start_date: string;
  end_date: string;
  active_start_time: string;
  active_end_time: string;
  created_at: string;
  creative: CreativeRow | CreativeRow[] | null;
}
interface CreativeRow {
  title: string;
  content_type: ContentType;
  storage_path: string;
}

function toCreative(value: CampaignFields["creative"]): NetworkCreative | null {
  const row = one(value);
  return row ? { title: row.title, contentType: row.content_type, url: getContentPublicUrl(row.storage_path) } : null;
}

type CampaignRow = CampaignFields & {
  network_campaigns: unknown;
  network_dispatches: {
    status: Approval;
    screens: number;
    host_business_id: string;
    host: { business_name: string; industry: string | null } | { business_name: string; industry: string | null }[] | null;
  }[];
};
interface NetworkRow {
  audience: Audience;
  days: number[];
  est_views: number;
  est_reach_day: number;
  est_cost: number;
  spent: number;
}

function toCampaign(row: CampaignRow, today: string): NetworkCampaign {
  const n = one(row.network_campaigns as NetworkRow | NetworkRow[]) as NetworkRow;
  const hosts = row.network_dispatches.map((d) => {
    const host = one(d.host);
    return { id: d.host_business_id, name: host?.business_name ?? "Removed business", industry: host?.industry ?? "", status: d.status, screens: d.screens };
  });
  const budget = Number(row.budget_amount ?? 0);
  return {
    id: row.id,
    name: row.name,
    brand: row.advertiser_name ?? "",
    stored: row.status,
    status: networkStatus({
      status: row.status,
      startDate: row.start_date,
      endDate: row.end_date,
      budget,
      spent: Number(n.spent),
      approvals: hosts.map((h) => h.status),
      today,
    }),
    creative: toCreative(row.creative),
    audience: n.audience,
    days: n.days,
    startDate: row.start_date,
    endDate: row.end_date,
    activeStart: row.active_start_time.slice(0, 5),
    activeEnd: row.active_end_time.slice(0, 5),
    frequencyMinutes: Number(row.frequency ?? 0),
    budget,
    spent: Number(n.spent),
    estViews: Number(n.est_views),
    estReachPerDay: Number(n.est_reach_day),
    estCost: Number(n.est_cost),
    hosts: hosts.sort((a, b) => b.screens - a.screens || a.name.localeCompare(b.name)),
    screens: hosts.reduce((sum, h) => sum + (h.status === "declined" ? 0 : h.screens), 0),
    createdAt: row.created_at,
  };
}

export async function listNetworkCampaigns(businessId: string, onlyId?: string): Promise<NetworkCampaign[]> {
  const admin = createAdminClient();
  if (!admin) return [];
  let query = admin
    .from("campaigns")
    .select(
      `${CAMPAIGN_FIELDS}, network_campaigns!inner(audience, days, est_views, est_reach_day, est_cost, spent), ` +
        "network_dispatches(status, screens, host_business_id, host:business_profiles!host_business_id(business_name, industry))",
    )
    .eq("business_id", businessId)
    .neq("status", "draft") // half-created: still being sent, or the send failed
    .order("created_at", { ascending: false });
  if (onlyId) query = query.eq("id", onlyId);
  const { data, error } = await query;
  if (error) {
    console.error("listNetworkCampaigns failed", error);
    return [];
  }
  const today = networkToday();
  return ((data ?? []) as unknown as CampaignRow[]).map((r) => toCampaign(r, today));
}

export async function getCampaignsReport(campaigns: NetworkCampaign[], from?: Date): Promise<NetworkReport> {
  return getReport({ campaignIds: campaigns.map((c) => c.id), from });
}

// ── Host side ────────────────────────────────────────────────────────────

export interface HostSettings {
  enabled: boolean;
  autoApprove: boolean;
  /** Null = the app default. */
  cpm: number | null;
}

export interface HostRequest {
  campaignId: string;
  name: string;
  brand: string;
  creative: NetworkCreative | null;
  approval: Approval;
  status: NetworkStatus;
  screens: number;
  startDate: string;
  endDate: string;
  activeStart: string;
  activeEnd: string;
  days: number[];
  frequencyMinutes: number;
  estViews: number;
  estEarnings: number;
  earned: LedgerTotals;
}

export interface HostNetwork {
  settings: HostSettings;
  requests: HostRequest[];
  days: LedgerRow[];
  last30: LedgerTotals;
  allTime: LedgerTotals;
  /** Screens an advertiser can book now (0 until outside ads are on). */
  bookable: number;
}

export async function getHostNetwork(businessId: string): Promise<HostNetwork> {
  const admin = createAdminClient();
  const none: LedgerTotals = { plays: 0, views: 0, reach: 0, cost: 0 };
  if (!admin) {
    return { settings: { enabled: false, autoApprove: false, cpm: null }, requests: [], days: [], last30: none, allTime: none, bookable: 0 };
  }
  const [settingsRes, dispatchRes, all, recent, rooms] = await Promise.all([
    admin.from("ad_network_hosts").select("enabled, auto_approve, cpm").eq("business_id", businessId).maybeSingle(),
    admin
      .from("network_dispatches")
      .select(`status, screens, est_views, est_earnings, created_at, campaign:campaigns!inner(${CAMPAIGN_FIELDS}, network_campaigns!inner(days, spent))`)
      .eq("host_business_id", businessId)
      .neq("campaign.status", "draft")
      .order("created_at", { ascending: false })
      .limit(200),
    getReport({ hostId: businessId }),
    getReport({ hostId: businessId, from: new Date(Date.now() - 29 * 86_400_000) }),
    listBookableRooms(),
  ]);
  if (dispatchRes.error) console.error("getHostNetwork: dispatches failed", dispatchRes.error);

  const today = networkToday();
  const earned = new Map(all.campaigns.map((r) => [r.key, r]));
  type Row = { status: Approval; screens: number; est_views: number; est_earnings: number; campaign: unknown };
  const requests = ((dispatchRes.data ?? []) as unknown as Row[]).map((d): HostRequest => {
    const c = one(d.campaign as CampaignRow | CampaignRow[])!;
    const n = one(c.network_campaigns as NetworkRow | NetworkRow[])!;
    return {
      campaignId: c.id,
      name: c.name,
      brand: c.advertiser_name ?? "",
      creative: toCreative(c.creative),
      approval: d.status,
      status: networkStatus({
        status: c.status,
        startDate: c.start_date,
        endDate: c.end_date,
        budget: Number(c.budget_amount ?? 0),
        spent: Number(n.spent),
        approvals: [d.status],
        today,
      }),
      screens: d.screens,
      startDate: c.start_date,
      endDate: c.end_date,
      activeStart: c.active_start_time.slice(0, 5),
      activeEnd: c.active_end_time.slice(0, 5),
      days: n.days,
      frequencyMinutes: Number(c.frequency ?? 0),
      estViews: Number(d.est_views),
      estEarnings: Number(d.est_earnings),
      earned: earned.get(c.id) ?? none,
    };
  });

  const s = settingsRes.data as { enabled: boolean; auto_approve: boolean; cpm: number | null } | null;
  return {
    settings: { enabled: s?.enabled ?? false, autoApprove: s?.auto_approve ?? false, cpm: s?.cpm == null ? null : Number(s.cpm) },
    requests,
    days: fillDays(recent.days, 30),
    last30: sumLedger(recent.days),
    allTime: sumLedger(all.campaigns),
    bookable: rooms.filter((r) => r.hostId === businessId).reduce((n, r) => n + r.cpms.length, 0),
  };
}

/** Ads this owner still has to approve or decline. 0 before the SQL is applied. */
export async function countPendingAds(businessId: string): Promise<number> {
  const admin = createAdminClient();
  if (!admin) return 0;
  const { data } = await admin
    .from("network_dispatches")
    .select("campaign_id, campaigns!inner(status, end_date)")
    .eq("host_business_id", businessId)
    .eq("status", "pending")
    .in("campaigns.status", ["active", "paused"])
    .gte("campaigns.end_date", networkToday());
  return data?.length ?? 0;
}
