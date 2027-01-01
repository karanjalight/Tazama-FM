import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { finishPlay } from "@/lib/social/play-history";

const seconds = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(86_400, Math.max(0, Math.round(v))) : null);

/** POST { id, listened, length }: how much of a play was heard, in seconds. */
export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { id?: unknown; listened?: unknown; length?: unknown } | null;
  const listened = seconds(body?.listened);
  if (typeof body?.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || listened === null) {
    return NextResponse.json({ error: "Invalid play." }, { status: 400 });
  }
  await finishPlay(profile.id, body.id, listened, seconds(body.length) ?? 0);
  return NextResponse.json({ ok: true });
}
