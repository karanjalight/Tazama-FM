import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { getComments } from "@/lib/social/posts";

/** GET ?post=: a post's comments, oldest first. */
export async function GET(request: Request) {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ comments: await getComments(me.id, new URL(request.url).searchParams.get("post") ?? "") });
}
