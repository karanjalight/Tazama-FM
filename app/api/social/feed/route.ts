import { after, NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { refreshPeople } from "@/lib/social/people";
import { getFeed } from "@/lib/social/posts";
import { isUuid } from "@/lib/social/song";

/** GET ?scope=all|following|user&user=&before=: the next posts. */
export async function GET(request: Request) {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(request.url).searchParams;
  const scope = q.get("scope");
  const before = q.get("before");
  const user = q.get("user") ?? undefined;
  if ((scope !== "all" && scope !== "following" && scope !== "user") || (before && Number.isNaN(Date.parse(before))) || (scope === "user" && !isUuid(user))) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const page = await getFeed(me.id, scope, { user, before, limit: scope === "user" ? 18 : 10 });
  after(() => refreshPeople(page.posts.flatMap((p) => p.by?.id ?? []), 3));
  return NextResponse.json(page);
}
