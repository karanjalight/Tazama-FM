"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";
import { getContentItem } from "@/lib/business/content-queries";
import { getBusinessViewer } from "@/lib/business/viewer";
import type { ActionResult, BusinessViewer } from "@/lib/business/types";
import { forecast, matchesAudience } from "@/lib/network/audience";
import { NETWORK_SCHEMA_HINT, isNetworkReady, listBookableRooms, networkToday } from "@/lib/network/queries";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

const list = z.array(z.string().max(200)).max(200);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a start and end date.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick the hours to run.");

const campaignSchema = z.object({
  name: z.string().trim().min(2, "Give the campaign a name.").max(120),
  creativeId: z.uuid("Add your ad first."),
  displaySeconds: z.number().int().min(5).max(60),
  audience: z.object({ vehicles: z.boolean(), routes: list, venues: z.boolean(), industries: list, cities: list }),
  startDate: date,
  endDate: date,
  days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day.").max(7),
  activeStart: time,
  activeEnd: time,
  frequencyMinutes: z.number().int().min(5).max(240),
  budget: z.number().min(500, "The smallest budget is KES 500.").max(100_000_000),
});
export type NetworkCampaignInput = z.infer<typeof campaignSchema>;

/** Owner or admin of an advertiser: sending a campaign commits its budget. */
async function requireAdvertiser(): Promise<
  { ok: true; viewer: BusinessViewer; admin: AdminClient } | { ok: false; error: string }
> {
  const viewer = await getBusinessViewer();
  if (!viewer || viewer.role === "manager" || viewer.vertical !== "advertiser") {
    return { ok: false, error: "You don't have permission to run campaigns." };
  }
  const admin = createAdminClient();
  return admin ? { ok: true, viewer, admin } : { ok: false, error: "Not configured (missing service-role key)." };
}

export type LaunchResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Books every matching screen at today's price and sends the ad to each owner.
 * Screens, prices and the ad are fixed from here on, because that's what the
 * owners approve.
 */
export async function launchCampaign(input: NetworkCampaignInput): Promise<LaunchResult> {
  const gate = await requireAdvertiser();
  if (!gate.ok) return gate;
  const { viewer, admin } = gate;
  const parsed = campaignSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  const c = parsed.data;
  if (c.endDate < c.startDate) return { ok: false, error: "The end date can't be before the start date." };
  if (c.endDate < networkToday()) return { ok: false, error: "The end date has already passed." };
  if (!(await isNetworkReady())) return { ok: false, error: NETWORK_SCHEMA_HINT };

  const creative = await getContentItem(viewer.businessId, c.creativeId);
  if (!creative || creative.purpose !== "ad_creative") return { ok: false, error: "That ad isn't in your library any more." };
  if (creative.contentType === "document") return { ok: false, error: "Use a video, an image or an audio file." };

  const rooms = (await listBookableRooms()).filter((r) => matchesAudience(r, c.audience));
  if (!rooms.length) return { ok: false, error: "No screens match. Widen who you want to reach." };
  const plan = { ...c, days: [...new Set(c.days)].sort() };
  const total = forecast(rooms, plan);
  if (total.days === 0) return { ok: false, error: "None of the days you picked fall between those dates." };
  if (total.plays === 0) return { ok: false, error: "The hours are too short for the ad to play. Widen them or play it more often." };

  // Stays a draft, which nothing serves, until every part of it is saved.
  const { data: campaign, error } = await admin
    .from("campaigns")
    .insert({
      business_id: viewer.businessId,
      name: c.name,
      advertiser_name: viewer.businessName,
      status: "draft",
      creative_id: creative.id,
      display_seconds: c.displaySeconds,
      frequency: String(c.frequencyMinutes),
      budget_type: "total",
      budget_amount: c.budget,
      start_date: c.startDate,
      end_date: c.endDate,
      active_start_time: c.activeStart,
      active_end_time: c.activeEnd,
    })
    .select("id")
    .single();
  if (error || !campaign) {
    console.error("launchCampaign: insert failed", error);
    return { ok: false, error: "Could not create the campaign." };
  }
  const id = campaign.id as string;

  const save = async () => {
    const { data: hosts, error: hostError } = await admin
      .from("ad_network_hosts")
      .select("business_id, auto_approve")
      .in("business_id", [...new Set(rooms.map((r) => r.hostId))]);
    if (hostError) return hostError;
    const steps: (() => PromiseLike<{ error: { message: string } | null }>)[] = [
      () =>
        admin.from("network_campaigns").insert({
          campaign_id: id,
          audience: c.audience,
          days: plan.days,
          est_views: total.views,
          est_reach_day: total.reachPerDay,
          est_cost: total.cost,
        }),
      () =>
        admin.from("network_dispatches").insert(
          (hosts ?? []).map((h) => {
            const theirs = rooms.filter((r) => r.hostId === h.business_id);
            // Their share of the budget, not of an unlimited campaign.
            const full = forecast(theirs, { ...plan, budget: Number.MAX_SAFE_INTEGER });
            return {
              campaign_id: id,
              host_business_id: h.business_id,
              status: h.auto_approve ? "approved" : "pending",
              decided_at: h.auto_approve ? new Date().toISOString() : null,
              screens: full.screens,
              est_views: full.views * total.funded,
              est_earnings: full.cost * total.funded,
            };
          }),
        ),
    ];
    const bookings = rooms.flatMap((r) =>
      r.devices.map((d) => ({ campaign_id: id, device_id: d.id, host_business_id: r.hostId, cpm: d.cpm })),
    );
    for (let i = 0; i < bookings.length; i += 500) {
      steps.push(() => admin.from("network_bookings").insert(bookings.slice(i, i + 500)));
    }
    // An owner putting their own ad in a paid campaign is their review of it.
    if (creative.status !== "approved") {
      steps.push(() =>
        admin
          .from("content_items")
          .update({ status: "approved", reviewed_by: viewer.userId ?? null, reviewed_at: new Date().toISOString() })
          .eq("id", creative.id),
      );
    }
    steps.push(() => admin.from("campaigns").update({ status: "active" }).eq("id", id));
    for (const step of steps) {
      const { error: stepError } = await step();
      if (stepError) return stepError;
    }
    return null;
  };
  const failed = await save();
  if (failed) {
    console.error("launchCampaign: failed, removing the half-made campaign", failed);
    await admin.from("campaigns").delete().eq("id", id); // made above by this call; the rest cascades
    return { ok: false, error: "Could not send the campaign. Try again." };
  }

  for (const path of ["/business/campaigns", "/business/dashboard"]) revalidatePath(path);
  return { ok: true, id };
}

/** Pause, resume or end. Ending is final: the screens go back to their owners. */
export async function setNetworkCampaignStatus(input: { id: string; status: "active" | "paused" | "completed" }): Promise<ActionResult> {
  const gate = await requireAdvertiser();
  if (!gate.ok) return gate;
  const parsed = z.object({ id: z.uuid(), status: z.enum(["active", "paused", "completed"]) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Campaign not found." };

  const { data, error } = await gate.admin
    .from("campaigns")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .eq("business_id", gate.viewer.businessId)
    .in("status", ["active", "paused"])
    .select("id, network_campaigns!inner(campaign_id)");
  if (error) {
    console.error("setNetworkCampaignStatus failed", error);
    return { ok: false, error: "Could not update the campaign." };
  }
  if (!data?.length) return { ok: false, error: "This campaign has already ended." };
  for (const path of ["/business/campaigns", `/business/campaigns/${parsed.data.id}`, "/business/dashboard"]) revalidatePath(path);
  return { ok: true };
}
