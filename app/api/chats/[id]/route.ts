import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { readThread } from "@/lib/chats/store";

/** GET ?before=: a page of a chat, newest last, with who has read up to where. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const before = new URL(request.url).searchParams.get("before");
  if (before && Number.isNaN(Date.parse(before))) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const page = await readThread((await params).id, me.id, before);
  return page ? NextResponse.json(page) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
