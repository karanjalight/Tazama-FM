import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { listFollows, searchPeople, suggestPeople } from "@/lib/social/people";

/** GET ?q=name, or ?list=followers|following&user=id, or neither for suggestions. */
export async function GET(request: Request) {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const p = new URL(request.url).searchParams;
  const [q, list, user] = [p.get("q"), p.get("list"), p.get("user")];
  const people = q ? await searchPeople(me.id, q) : list === "followers" || list === "following" ? await listFollows(me.id, user ?? me.id, list) : await suggestPeople(me.id, 12);
  return NextResponse.json({ people });
}
