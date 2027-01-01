import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { act, getLive, learnLength, readAct } from "@/lib/live/store";

interface Ctx { params: Promise<{ slug: string }> }
const notFound = () => NextResponse.json({ error: "Not found" }, { status: 404 });

/** GET: the room as it is now, which also keeps the caller in it. ?v=&d= tells it how long song number v is. */
export async function GET(request: Request, { params }: Ctx) {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const state = await getLive((await params).slug, me.id, true);
  if (!state) return notFound();
  const q = new URL(request.url).searchParams;
  const [v, d] = [Number(q.get("v")), Number(q.get("d"))];
  if (d > 0 && state.playback.durationMs === null && state.playback.version === v && state.status === "in") await learnLength(state.room.id, v, d);
  return NextResponse.json(state);
}

/** POST { do, … }: one thing in the room, answered with how the room looks after it. */
export async function POST(request: Request, { params }: Ctx) {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const a = readAct(await request.json().catch(() => null));
  if (!a) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { slug } = await params;
  const answer = await act(slug, me.id, a);
  const state = a.do === "leave" ? null : await getLive(slug, me.id, answer !== "gone");
  return NextResponse.json({ answer, state });
}
