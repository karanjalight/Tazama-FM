import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { listChats } from "@/lib/chats/store";

/** GET: the viewer's chats, latest first. */
export async function GET() {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ chats: await listChats(me.id) });
}
