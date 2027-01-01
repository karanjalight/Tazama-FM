"use server";

import { getCurrentProfile } from "@/lib/auth/profile";
import { openDm, sendMessage } from "@/lib/chats/store";
import { getLive } from "@/lib/live/store";
import { isUuid } from "@/lib/social/song";
import { createAdminClient } from "@/lib/supabase/admin";

/** Send people a way into this room, in a chat each. In a private room that also lets them in. */
export async function inviteAction(slug: string, people: string[]): Promise<{ ok: boolean; sent: number }> {
  const me = await getCurrentProfile();
  const admin = createAdminClient();
  const state = me && typeof slug === "string" && (await getLive(slug, me.id, false));
  if (!me || !admin || !state || state.status === "removed" || !Array.isArray(people)) return { ok: false, sent: 0 };
  const list = [...new Set(people.filter(isUuid))].filter((id) => id !== me.id).slice(0, 20);
  const sent = await Promise.all(list.map(async (id) => {
    const chat = await openDm(me.id, id);
    if (!chat) return 0;
    // Someone the host removed stays out: an invite never overwrites that.
    if (state.room.access === "private") await admin.from("room_members").upsert({ room_id: state.room.id, user_id: id, role: "listener" }, { onConflict: "room_id,user_id", ignoreDuplicates: true });
    return (await sendMessage(chat, me.id, { kind: "room", meta: { slug: state.room.slug, name: state.room.name } })) ? 1 : 0;
  }));
  const n = sent.reduce<number>((a, b) => a + b, 0);
  return { ok: n > 0, sent: n };
}
