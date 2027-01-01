import type { Metadata } from "next";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";

import { Profile } from "@/components/social/profile";
import { getCurrentProfile } from "@/lib/auth/profile";
import { listUserBadges } from "@/lib/gamification/store";
import { getListening } from "@/lib/social/mind";
import { findPerson, refreshPeople } from "@/lib/social/people";
import { getFeed } from "@/lib/social/posts";

export const metadata: Metadata = { title: "Profile" };

/** Someone's profile, by @handle or id. */
export default async function PersonPage({ params }: { params: Promise<{ person: string }> }) {
  const viewer = await getCurrentProfile();
  if (!viewer) redirect("/login");
  const person = await findPerson(viewer.id, (await params).person);
  if (!person) notFound();
  const [first, listening, badges] = person.youBlocked ? [{ posts: [], next: null }, null, []] : await Promise.all([
    getFeed(viewer.id, "user", { user: person.id, limit: 18 }),
    person.open ? getListening(person.id) : null,
    listUserBadges(person.id),
  ]);
  after(() => refreshPeople([person.id]));
  return <Profile key={`${person.id}:${person.youBlocked}`} person={person} first={first} listening={listening} badges={badges} />;
}
