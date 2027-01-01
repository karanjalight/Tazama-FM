import { redirect } from "next/navigation";

import { getCurrentProfile } from "@/lib/auth/profile";
import { getMe } from "@/lib/social/people";

/** A steady link to your own profile, whatever your handle is today. */
export default async function MePage() {
  const viewer = await getCurrentProfile();
  const me = viewer && (await getMe(viewer));
  redirect(me ? `/dashboard/people/${me.handle}` : "/dashboard/people");
}
