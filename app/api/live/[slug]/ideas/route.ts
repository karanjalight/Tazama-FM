import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { getIdeas, getLive } from "@/lib/live/store";

/** GET: songs that would suit this room and the people in it. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const state = await getLive((await params).slug, me.id, false);
  if (!state || state.status !== "in") return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ songs: await getIdeas(state, 12) });
}
