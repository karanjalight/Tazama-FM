/**
 * The "business viewer" — the current signed-in account resolved against a
 * business: either its owner, or an invited staff member. SERVER ONLY.
 *
 * Unlike rooms, the business dashboard requires a real Supabase session (no
 * demo-session support) — this is a paid B2B surface.
 */
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { verticalForIndustry } from "@/lib/business/verticals";
import type { BusinessViewer } from "@/lib/business/types";
import { parseTourMeta, TOUR_META_KEY } from "@/lib/business/onboarding-tour";
import { CHECKLIST_META_KEY, parseChecklistDismissedAt } from "@/lib/business/onboarding-checklist";

export async function getBusinessViewer(): Promise<BusinessViewer | null> {
  // Require a real Supabase session — no demo-session fallback for the business dashboard.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const onboarding = {
    userId: user.id,
    tourMeta: parseTourMeta(metadata[TOUR_META_KEY]),
    checklistDismissedAt: parseChecklistDismissedAt(metadata[CHECKLIST_META_KEY]),
  };

  const profile = await getCurrentProfile();
  if (!profile) return null;

  if (profile.accountType === "business" && profile.business) {
    return {
      businessId: profile.id,
      businessName: profile.business.businessName,
      vertical: verticalForIndustry(profile.business.industry),
      role: "owner",
      staffId: null,
      branchIds: "all",
      ...onboarding,
    };
  }

  if (!profile.email) return null;

  const admin = createAdminClient();
  if (!admin) return null;

  // Auto-claim a pending invite, but only if there is exactly one (ambiguous cases
  // require manual resolution). Do NOT blind-update by email, as the same email can
  // have pending invites at multiple businesses simultaneously.
  const { data: pendingInvites } = await admin
    .from("business_staff")
    .select("id")
    .eq("email", profile.email.toLowerCase())
    .is("user_id", null);

  if (pendingInvites?.length === 1) {
    await admin
      .from("business_staff")
      .update({ user_id: profile.id, accepted_at: new Date().toISOString() })
      .eq("id", pendingInvites[0].id);
  }

  const { data: staffRows } = await admin
    .from("business_staff")
    .select("id, business_id, role, accepted_at")
    .eq("user_id", profile.id)
    .order("accepted_at", { ascending: false, nullsFirst: false });
  const staff = staffRows?.[0];
  if (!staff) return null;

  const { data: business } = await admin
    .from("business_profiles")
    .select("business_name, industry")
    .eq("id", staff.business_id)
    .maybeSingle();
  if (!business) return null;

  let branchIds: string[] | "all" = "all";
  if (staff.role === "manager") {
    const { data: rows } = await admin
      .from("business_staff_branches")
      .select("branch_id")
      .eq("staff_id", staff.id);
    branchIds = (rows ?? []).map((r) => r.branch_id as string);
  }

  return {
    businessId: staff.business_id,
    businessName: business.business_name,
    vertical: verticalForIndustry(business.industry),
    role: staff.role,
    staffId: staff.id,
    branchIds,
    ...onboarding,
  };
}

/** Whether the viewer may act on a specific branch (admins/owner: all; managers: assigned only). */
export function canActOnBranch(viewer: BusinessViewer, branchId: string): boolean {
  return viewer.branchIds === "all" || viewer.branchIds.includes(branchId);
}
