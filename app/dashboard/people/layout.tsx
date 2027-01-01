import { redirect } from "next/navigation";

import { MeProvider } from "@/components/social/me";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getMe } from "@/lib/social/people";

export default async function PeopleLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  const me = await getMe(profile);
  if (!me) return <div className="py-24 text-center"><h1 className="text-2xl font-bold">People is taking a break</h1><p className="mt-2 text-muted-foreground">It will be back shortly. Your music still works as usual.</p></div>;
  return <MeProvider me={me}>{children}</MeProvider>;
}
