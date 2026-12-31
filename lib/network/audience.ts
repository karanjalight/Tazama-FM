/**
 * Who an advertiser's campaign reaches and what it should cost. Pure and
 * client-safe: the campaign builder and the server run the same code, so the
 * forecast on screen is the one saved with the campaign.
 */
import {
  DEFAULT_AD_CPM_KES,
  projectCampaignDelivery,
  runningDays,
  windowMinutes,
  type ProjectionRoom,
} from "../business/ad-estimates";

export type PlaceKind = "vehicle" | "venue";

/** One room or vehicle whose owner accepts outside ads. */
export interface NetworkRoom {
  hostId: string;
  hostName: string;
  kind: PlaceKind;
  industry: string;
  city: string | null;
  route: { key: string; label: string } | null;
  capacity: number | null;
  roomType: string | null;
  /** All paired screens in the room. */
  pairedScreens: number;
  /** Screens that can be booked, with their price per 1,000 views. */
  cpms: number[];
}

/** An empty list means "all of them". */
export interface Audience {
  vehicles: boolean;
  routes: string[];
  venues: boolean;
  industries: string[];
  cities: string[];
}

export const EVERYONE: Audience = { vehicles: true, routes: [], venues: true, industries: [], cities: [] };
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export const TIME_PRESETS = [
  { label: "All day", start: "06:00", end: "22:00" },
  { label: "Morning commute", start: "06:00", end: "09:00" },
  { label: "Lunch", start: "12:00", end: "14:00" },
  { label: "Evening commute", start: "16:00", end: "20:00" },
  { label: "Night out", start: "19:00", end: "01:00" },
] as const;

/** Two saccos on the same route share a key, so an advertiser picks it once. */
export function routeKey(code: string, origin: string, destination: string): string {
  return [code, origin, destination].map((s) => s.trim().toLowerCase().replace(/\s+/g, " ")).join("|");
}

export function matchesAudience(room: Pick<NetworkRoom, "kind" | "industry" | "city" | "route">, a: Audience): boolean {
  if (room.kind === "vehicle") {
    return a.vehicles && (a.routes.length === 0 || (room.route !== null && a.routes.includes(room.route.key)));
  }
  return (
    a.venues &&
    (a.industries.length === 0 || a.industries.includes(room.industry)) &&
    (a.cities.length === 0 || (room.city !== null && a.cities.includes(room.city)))
  );
}

export interface AudienceOption {
  value: string;
  label: string;
  screens: number;
}

/** What can be picked, from the screens that exist. Biggest first. */
export function audienceOptions(rooms: NetworkRoom[]): { routes: AudienceOption[]; industries: AudienceOption[]; cities: AudienceOption[] } {
  const tally = (pick: (r: NetworkRoom) => { value: string; label: string } | null) => {
    const out = new Map<string, AudienceOption>();
    for (const room of rooms) {
      const o = pick(room);
      if (!o) continue;
      const seen = out.get(o.value) ?? { ...o, screens: 0 };
      seen.screens += room.cpms.length;
      out.set(o.value, seen);
    }
    return [...out.values()].sort((a, b) => b.screens - a.screens || a.label.localeCompare(b.label));
  };
  const venue = (r: NetworkRoom) => r.kind === "venue";
  return {
    routes: tally((r) => (r.route ? { value: r.route.key, label: r.route.label } : null)),
    industries: tally((r) => (venue(r) ? { value: r.industry, label: r.industry } : null)),
    cities: tally((r) => (venue(r) && r.city ? { value: r.city, label: r.city } : null)),
  };
}

export interface CampaignPlan {
  startDate: string;
  endDate: string;
  days: number[];
  activeStart: string;
  activeEnd: string;
  frequencyMinutes: number;
  budget: number;
}

export interface NetworkForecast {
  screens: number;
  hosts: number;
  /** Days in the date range that the campaign runs on. */
  days: number;
  plays: number;
  views: number;
  /** People on a running day, at the pace the budget allows. Not multiplied by
   * days: the same commuter rides every day and would be counted repeatedly. */
  reachPerDay: number;
  /** What delivery costs, never above the budget. */
  cost: number;
  /** Share of the full schedule the budget pays for, 0–1. Plays are spread
   * over the dates (see isOnPace), so below 1 the ad simply plays less often. */
  funded: number;
}

export function forecast(rooms: NetworkRoom[], plan: CampaignPlan): NetworkForecast {
  const projection: ProjectionRoom[] = rooms.map((r) => ({
    capacity: r.capacity,
    roomType: r.roomType,
    pairedScreens: r.pairedScreens,
    targetedPlayers: r.cpms.length,
    cpm: r.cpms.length ? r.cpms.reduce((a, b) => a + b, 0) / r.cpms.length : DEFAULT_AD_CPM_KES,
  }));
  const p = projectCampaignDelivery({
    rooms: projection,
    frequencyMinutes: plan.frequencyMinutes,
    maxPlaysPerDay: null,
    activeStart: plan.activeStart,
    activeEnd: plan.activeEnd,
    startDate: plan.startDate,
    endDate: plan.endDate,
    weekdays: plan.days,
    budget: { type: "total", amount: null },
  });
  const fullCost = p.revenuePerDay * p.days;
  const funded = fullCost > 0 ? Math.min(1, plan.budget / fullCost) : 1;
  return {
    screens: rooms.reduce((n, r) => n + r.cpms.length, 0),
    hosts: new Set(rooms.map((r) => r.hostId)).size,
    days: p.days,
    plays: p.totalPlays * funded,
    views: p.totalViews * funded,
    reachPerDay: p.days > 0 ? p.reachPerDay * funded : 0,
    cost: fullCost * funded,
    funded,
  };
}

/**
 * Whether a campaign may play again now without getting ahead of its budget.
 * What's left is shared equally over the days still to run, and released
 * through the day as its hours go by, so the evening isn't left with nothing.
 */
export function isOnPace(
  c: {
    budget: number | null;
    spent: number;
    spentToday: number;
    endDate: string | null;
    days: number[];
    activeStart: string | null;
    activeEnd: string | null;
  },
  now: { isoDate: string; minutes: number },
): boolean {
  if (!c.budget) return true;
  const daysLeft = Math.max(1, runningDays(now.isoDate, c.endDate, c.days) ?? 1);
  const today = (c.budget - (c.spent - c.spentToday)) / daysLeft;
  const { start, length } = windowMinutes(c.activeStart, c.activeEnd);
  const elapsed = (now.minutes - start + 1440) % 1440;
  return c.spentToday <= today * Math.min(1, elapsed / length);
}

export type NetworkStatus = "Waiting for approval" | "Live" | "Scheduled" | "Paused" | "Declined" | "Budget used" | "Ended";

export function networkStatus(input: {
  status: string;
  startDate: string | null;
  endDate: string | null;
  budget: number | null;
  spent: number;
  approvals: ("pending" | "approved" | "declined")[];
  today: string;
}): NetworkStatus {
  if (input.budget !== null && input.budget > 0 && input.spent >= input.budget) return "Budget used";
  if (input.status === "completed" || input.status === "archived") return "Ended";
  if (input.endDate && input.endDate < input.today) return "Ended";
  if (input.approvals.length > 0 && input.approvals.every((a) => a === "declined")) return "Declined";
  if (input.status === "paused") return "Paused";
  if (!input.approvals.includes("approved")) return "Waiting for approval";
  return input.startDate && input.startDate > input.today ? "Scheduled" : "Live";
}

export function describeAudience(a: Audience, routeLabels: Map<string, string> = new Map()): string {
  const parts: string[] = [];
  if (a.vehicles) {
    parts.push(a.routes.length ? `Vehicles on ${a.routes.map((r) => routeLabels.get(r) ?? r.split("|")[0]).join(", ")}` : "All vehicles");
  }
  if (a.venues) {
    const where = a.cities.length ? ` in ${a.cities.join(", ")}` : "";
    parts.push(`${a.industries.length ? a.industries.join(", ") : "All venues"}${where}`);
  }
  return parts.join(" + ") || "Nobody";
}
