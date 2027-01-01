/**
 * YouTube gives a project a fixed number of units a day (10,000 unless Google
 * has raised it). Every call is counted here, and work that can wait stops
 * first, so a listener's own search still gets through late in the day.
 * SERVER ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";

const DAILY = Number(process.env.YOUTUBE_DAILY_UNITS) || 10_000;

/** How much of the day's units each kind of work may use up to. */
const SHARE = { background: 0.6, waiting: 0.95, cheap: 1 } as const;
export type Need = keyof typeof SHARE;

/** True when the units are there, and takes them. */
export async function spend(units: number, need: Need): Promise<boolean> {
  const { data, error } = (await createAdminClient()?.rpc("spend_youtube", { p_units: units, p_limit: Math.floor(DAILY * SHARE[need]) })) ?? {};
  // No counter to ask: let YouTube itself decide.
  return error ? true : data !== false;
}

/** Call with a failed reply: stops further calls today if the units are gone. */
export async function noteRefusal(status: number, body: string): Promise<void> {
  if (status === 403 && /quotaExceeded|dailyLimitExceeded/.test(body)) {
    await createAdminClient()?.rpc("youtube_exhausted", { p_limit: DAILY });
  }
}
