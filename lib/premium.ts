/**
 * AI premium entitlement — the $3 add-on that gates the concierge (chat +
 * playlists). **SERVER ONLY**: reads/writes `premium_access` with the
 * service-role client, and resolves the signed-in user for route guards.
 *
 * Distinct from the account-level room plans in `lib/billing/*` (free /
 * individual / business): AI premium is a per-user product, keyed on
 * `user_id -> auth.users`. It's granted by the Paystack webhook
 * (`/api/billing/webhook`, product:"ai" branch) via `activatePremium`.
 */
import { AI_FREE_PROMPTS } from "@/lib/billing/ai";
import { createAdminClient } from "@/lib/supabase/admin";

const PREMIUM_DAYS = 30;

/**
 * Is this user's AI premium active right now?
 * Active = a `premium_access` row with status "active" AND (no expiry OR an
 * expiry still in the future). Defaults to false when unset or unreachable.
 */
export async function requirePremium(userId: string): Promise<boolean> {
  if (!userId) return false;
  const admin = createAdminClient();
  if (!admin) return false;

  const { data } = await admin
    .from("premium_access")
    .select("status, expires_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (!data || data.status !== "active") return false;
  const expires = data.expires_at as string | null;
  if (expires && new Date(expires).getTime() <= Date.now()) return false;
  return true;
}

/**
 * Grant (or renew) AI premium for a user — called by the Paystack webhook on a
 * successful AI charge. Sets status "active" and expires_at = now + 30 days as an
 * ABSOLUTE value, which makes duplicate webhook deliveries idempotent: a repeat
 * of the same charge lands on the same ~now+30 window rather than stacking.
 */
export async function activatePremium(
  userId: string,
  days: number = PREMIUM_DAYS,
): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin || !userId) return false;

  const now = Date.now();
  const expiresAt = new Date(now + days * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await admin.from("premium_access").upsert(
    {
      user_id: userId,
      status: "active",
      expires_at: expiresAt,
      updated_at: new Date(now).toISOString(),
    },
    { onConflict: "user_id" },
  );
  return !error;
}

/** Free prompts someone still has. Only matters without a subscription. */
export async function freePromptsLeft(userId: string): Promise<number> {
  const admin = createAdminClient();
  if (!admin || !userId) return 0;
  const { data, error } = await admin.from("premium_access").select("free_used").eq("user_id", userId).maybeSingle();
  return error ? 0 : Math.max(0, AI_FREE_PROMPTS - ((data?.free_used as number | undefined) ?? 0));
}

/** What one prompt runs on. `freeLeft` is null for subscribers, who aren't counted. */
export interface Prompt {
  freeLeft: number | null;
  /** Give a free prompt back when it got no answer. */
  refund: () => Promise<number | null>;
}

/** Take a prompt: subscribers always can, everyone else has a few free ones. Null means it's time to subscribe. */
export async function takePrompt(userId: string): Promise<Prompt | null> {
  if (await requirePremium(userId)) return { freeLeft: null, refund: async () => null };
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.rpc("concierge_spend", { p_user: userId, p_limit: AI_FREE_PROMPTS });
  if (error) console.error("counting a free prompt failed", error.message);
  if (typeof data !== "number") return null;
  return {
    freeLeft: data,
    refund: async () => {
      const { error } = await admin.rpc("concierge_refund", { p_user: userId });
      return error ? data : data + 1;
    },
  };
}
