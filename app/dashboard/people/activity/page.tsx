import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ActivityList } from "@/components/social/activity-list";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getActivity } from "@/lib/social/posts";

export const metadata: Metadata = { title: "Activity" };

export default async function ActivityPage() {
  const viewer = await getCurrentProfile();
  if (!viewer) redirect("/login");
  return <div className="mx-auto max-w-xl"><h1 className="mb-4 text-3xl font-extrabold tracking-tight">Activity</h1><ActivityList items={await getActivity(viewer.id)} /></div>;
}
