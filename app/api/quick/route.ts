import { NextResponse } from "next/server";

import { getCountsAction, getMessageNotificationAction, getVoiceNoteUrlAction, listPendingVoiceNotesAction, markReadAction, markVoiceNotePlayedAction, trackSharePlayedAction } from "@/app/dashboard/chats/actions";
import { likeTrack, unlikeTrack } from "@/app/dashboard/likes/actions";
import { followAction, seeActivityAction } from "@/app/dashboard/people/actions";
import type { Quick } from "@/lib/quick";
import { logPlayAction } from "@/lib/social/actions";

/** Each one checks who's asking, and what they're asking about, itself. */
const QUICK: Quick = {
  counts: getCountsAction,
  pendingVoice: listPendingVoiceNotesAction,
  describe: getMessageNotificationAction,
  voiceUrl: getVoiceNoteUrlAction,
  voicePlayed: markVoiceNotePlayedAction,
  sharePlayed: trackSharePlayedAction,
  read: markReadAction,
  played: logPlayAction,
  like: likeTrack,
  unlike: unlikeTrack,
  follow: followAction,
  seen: seeActivityAction,
};

/** POST { do, args }: see lib/quick.ts. */
export async function POST(request: Request) {
  const body = request.headers.get("content-type")?.startsWith("application/json") ? ((await request.json().catch(() => null)) as { do?: unknown; args?: unknown } | null) : null;
  if (typeof body?.do !== "string" || !Object.hasOwn(QUICK, body.do) || !Array.isArray(body.args)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const run = QUICK[body.do as keyof Quick] as (...args: unknown[]) => Promise<unknown>;
  try {
    return NextResponse.json({ result: (await run(...body.args)) ?? null });
  } catch (error) {
    console.error(`[quick] ${body.do}`, error);
    return NextResponse.json({ error: "That didn’t work." }, { status: 500 });
  }
}
