/** Pure rules for vehicles and routes. No app imports, so `*.test.ts` can run it directly. */

export const VEHICLE_TYPES = ["Matatu (14-seater)", "Minibus", "Bus", "Electric bus"] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const DEFAULT_SEATS: Record<VehicleType, number> = {
  "Matatu (14-seater)": 14,
  Minibus: 33,
  Bus: 51,
  "Electric bus": 36,
};

/**
 * One canonical spelling per plate, so "kda123a" and "KDA 123A" can't both be
 * added. Returns null when it can't be a plate.
 */
export function normalizePlate(raw: string): string | null {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact.length < 4 || compact.length > 10 || !/\d/.test(compact)) return null;
  const kenyan = compact.match(/^(K[A-Z]{2})(\d{3}[A-Z]?)$/);
  return kenyan ? `${kenyan[1]} ${kenyan[2]}` : compact;
}

export function vehicleDisplayName(plate: string, nickname: string | null | undefined): string {
  const nick = nickname?.trim();
  return nick ? `${nick} (${plate})` : plate;
}

export function routeLabel(route: { code: string; origin: string; destination: string }): string {
  return `${route.code} · ${route.origin} – ${route.destination}`;
}

/** Rides are counted by the Kenyan day. */
export const FLEET_TIMEZONE = "Africa/Nairobi";

/** YYYY-MM-DD in the fleet's timezone, the day a ride is counted under. */
export function rideDate(now: Date, timezone: string = FLEET_TIMEZONE): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
