/** Block-list data layer. SERVER ONLY — writes via the service-role client. */
import { createAdminClient } from "@/lib/supabase/admin";

export async function blockUser(blockerId: string, blockedId: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin || !blockerId || !blockedId || blockerId === blockedId) return false;

  const { error } = await admin
    .from("blocked_users")
    .upsert(
      { blocker_id: blockerId, blocked_id: blockedId },
      { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true },
    );
  if (error) return false;
  // A block ends any follow between the two.
  await admin.from("user_follows").delete().or(`and(follower_id.eq.${blockerId},followee_id.eq.${blockedId}),and(follower_id.eq.${blockedId},followee_id.eq.${blockerId})`);
  return true;
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;

  const { error } = await admin
    .from("blocked_users")
    .delete()
    .eq("blocker_id", blockerId)
    .eq("blocked_id", blockedId);
  return !error;
}
