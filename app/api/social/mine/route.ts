import { NextResponse } from "next/server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { readSong } from "@/lib/social/song";

/** GET: songs you've played or liked lately, to post or send without searching. */
export async function GET() {
  const me = await getCurrentProfile();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  const [plays, likes] = await Promise.all([
    admin?.from("play_history").select("youtube_id, title, artist").eq("user_id", me.id).order("played_at", { ascending: false }).limit(60),
    admin?.from("liked_tracks").select("youtube_id:video_id, title, artist").eq("user_id", me.id).order("created_at", { ascending: false }).limit(20),
  ]);
  const seen = new Set<string>();
  const songs = [...(plays?.data ?? []), ...(likes?.data ?? [])].flatMap((r) => readSong({ youtubeId: r.youtube_id, title: r.title, artist: r.artist }) ?? []).filter((s) => !seen.has(s.youtubeId) && seen.add(s.youtubeId));
  return NextResponse.json({ songs: songs.slice(0, 30) });
}
