import { redirect } from "next/navigation";

import { ChatsShell } from "@/components/chats/chats-shell";
import { getCurrentProfile } from "@/lib/auth/profile";
import { listChats } from "@/lib/chats/store";

export default async function ChatsLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  return <ChatsShell chats={await listChats(profile.id)} viewerId={profile.id}>{children}</ChatsShell>;
}
