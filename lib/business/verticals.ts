/**
 * Which dashboard a business gets, decided by the industry picked at signup.
 * Pure and client-safe.
 *
 * Every vertical runs on the same engine (branches, rooms, screens, playback,
 * ads). A vertical only changes the navigation, the pages and the wording. To
 * add one: add its industry here, then a nav list in
 * components/business/business-nav-items.ts and an overview page.
 */
export type BusinessVertical = "venue" | "transport";

/** Stored verbatim in `business_profiles.industry` — changing it orphans accounts. */
export const TRANSPORT_INDUSTRY = "Public Transport (Sacco / PSV)";

export function verticalForIndustry(industry: string | null | undefined): BusinessVertical {
  return industry === TRANSPORT_INDUSTRY ? "transport" : "venue";
}
