import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Studio } from "@/components/social/studio";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getMyLook } from "@/lib/social/people";

export const metadata: Metadata = { title: "Your character" };

export default async function StudioPage() {
  const viewer = await getCurrentProfile();
  if (!viewer) redirect("/login");
  const mine = await getMyLook(viewer);
  if (!mine) redirect("/dashboard/people");
  return <Studio {...mine} />;
}
