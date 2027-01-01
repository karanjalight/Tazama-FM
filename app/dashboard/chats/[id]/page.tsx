import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Thread } from "@/components/chats/thread";
import { getCurrentProfile } from "@/lib/auth/profile";
import { listChats, readThread, threadBlocked } from "@/lib/chats/store";
import { getPeople } from "@/lib/social/people";

export const metadata: Metadata = { title: "Chats" };

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  const { id } = await params;
  const [[chat], page, blocked] = await Promise.all([listChats(profile.id, id), readThread(id, profile.id), threadBlocked(id, profile.id)]);
  if (!chat || !page) redirect("/dashboard/chats");
  const people = await getPeople(profile.id, chat.people.map((p) => p.id), true);
  return <Thread key={id} chat={chat} people={chat.people.flatMap((p) => people.get(p.id) ?? [])} viewerId={profile.id} first={page} blocked={blocked} />;
}
