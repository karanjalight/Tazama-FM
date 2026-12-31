"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingSchemaError } from "@/lib/business/ad-screens";
import { getBusinessViewer } from "@/lib/business/viewer";
import type { ActionResult, BusinessViewer } from "@/lib/business/types";
import { NETWORK_SCHEMA_HINT } from "@/lib/network/queries";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

/** Owner or admin of a business that has screens. */
async function requireHost(): Promise<{ ok: true; viewer: BusinessViewer; admin: AdminClient } | { ok: false; error: string }> {
  const viewer = await getBusinessViewer();
  if (!viewer || viewer.role === "manager" || viewer.vertical === "advertiser") {
    return { ok: false, error: "Only an owner or admin can manage outside ads." };
  }
  const admin = createAdminClient();
  return admin ? { ok: true, viewer, admin } : { ok: false, error: "Not configured (missing service-role key)." };
}

function revalidate() {
  for (const path of ["/business/advertisements/outside-ads", "/business/dashboard"]) revalidatePath(path);
}

const settingsSchema = z.object({
  enabled: z.boolean(),
  autoApprove: z.boolean(),
  cpm: z.number().min(1, "Enter a price of KES 1 or more.").max(1_000_000).nullable(),
});

export async function saveHostSettings(input: z.infer<typeof settingsSchema>): Promise<ActionResult> {
  const gate = await requireHost();
  if (!gate.ok) return gate;
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the settings and try again." };
  const { error } = await gate.admin.from("ad_network_hosts").upsert({
    business_id: gate.viewer.businessId,
    enabled: parsed.data.enabled,
    auto_approve: parsed.data.autoApprove,
    cpm: parsed.data.cpm,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("saveHostSettings failed", error);
    return { ok: false, error: isMissingSchemaError(error) ? NETWORK_SCHEMA_HINT : "Could not save. Try again." };
  }
  revalidate();
  return { ok: true };
}

/** Approve, decline, or stop an ad approved earlier. Screens pick it up within
 * about 30 seconds, on their next check for ads. */
export async function decideOutsideAd(input: { campaignId: string; decision: "approved" | "declined" }): Promise<ActionResult> {
  const gate = await requireHost();
  if (!gate.ok) return gate;
  const parsed = z.object({ campaignId: z.uuid(), decision: z.enum(["approved", "declined"]) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Ad not found." };
  const { data, error } = await gate.admin
    .from("network_dispatches")
    .update({ status: parsed.data.decision, decided_at: new Date().toISOString() })
    .eq("campaign_id", parsed.data.campaignId)
    .eq("host_business_id", gate.viewer.businessId)
    .select("campaign_id");
  if (error) {
    console.error("decideOutsideAd failed", error);
    return { ok: false, error: "Could not save your decision. Try again." };
  }
  if (!data?.length) return { ok: false, error: "Ad not found." };
  revalidate();
  return { ok: true };
}
