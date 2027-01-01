import type { Metadata } from "next";
import { after } from "next/server";
import { redirect } from "next/navigation";

import { Discover } from "@/components/social/discover";
import { Feed } from "@/components/social/feed";
import { Rail } from "@/components/social/me-card";
import { PeopleHeader } from "@/components/social/people-header";
import { Ranking } from "@/components/social/ranking";
import { Stories } from "@/components/social/stories";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getMe, getRanking, getStories, refreshPeople, suggestPeople } from "@/lib/social/people";
import { dailyBattle, getFeed } from "@/lib/social/posts";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ tab?: string; range?: string; who?: string }> }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  const { tab, range, who } = await searchParams;

  if (tab === "discover") {
    const people = await suggestPeople(profile.id, 40);
    after(() => refreshPeople([profile.id, ...people.map((p) => p.id)]));
    return <div className="@container space-y-6"><PeopleHeader tab="discover" /><Discover people={people} /></div>;
  }
  if (tab === "rankings") {
    const over = range === "all" ? "all" : "week";
    return <div className="space-y-6"><PeopleHeader tab="rankings" /><Ranking ranked={await getRanking(profile.id, over, who === "following")} range={over} friends={who === "following"} /></div>;
  }
  const [me, stories, feed, daily, people] = await Promise.all([getMe(profile), getStories(profile.id), getFeed(profile.id, "all"), dailyBattle(profile.id), suggestPeople(profile.id, 12)]);
  after(() => refreshPeople([profile.id, ...people.map((p) => p.id), ...stories.map((s) => s.person.id)]));
  return (
    <div className="@container">
      <div className="flex justify-center gap-10">
        <div className="w-full max-w-xl min-w-0 space-y-4">
          <PeopleHeader tab="feed" />
          <Stories stories={stories} />
          <Feed first={feed} daily={daily} people={people} stories={stories} />
        </div>
        {me && <Rail me={me} people={people} />}
      </div>
    </div>
  );
}
