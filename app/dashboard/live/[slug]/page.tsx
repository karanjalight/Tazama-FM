import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { LiveRoom } from "@/components/live-room/room";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getLive } from "@/lib/live/store";

interface Props { params: Promise<{ slug: string }> }

export const metadata: Metadata = { title: "Live room" };

export default async function LiveRoomPage({ params }: Props) {
  const { slug } = await params;
  const me = await getCurrentProfile();
  if (!me) redirect("/login");
  // Only looks. The page itself goes in, so a link loaded early by the browser never counts as someone being here.
  const live = await getLive(slug, me.id, false);
  if (!live) notFound();
  return <LiveRoom key={slug} first={live} />;
}
