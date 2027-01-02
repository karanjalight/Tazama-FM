import Link from "next/link";
import { redirect } from "next/navigation";

import { Logo } from "@/components/brand/logo";
import { Sidebar } from "@/components/dashboard/sidebar";
import { MobileSidebar } from "@/components/dashboard/mobile-sidebar";
import { MobileBottomNav } from "@/components/dashboard/mobile-bottom-nav";
import { ProfileMenu } from "@/components/dashboard/profile-menu";
import { NowPlayingBar } from "@/components/dashboard/now-playing-bar";
import { DashboardMain } from "@/components/dashboard/dashboard-main";
import { LiveProvider } from "@/components/live-room/live-provider";
import { PlayerProvider } from "@/components/player/player-provider";
import { NowPlayingPanel } from "@/components/player/now-playing-panel";
import { LikesProvider } from "@/components/likes/likes-provider";
import { NotificationProvider } from "@/components/notifications/notification-provider";
import { CreateRoomButton } from "@/components/dashboard/create-room-button";
import { DarkByDefault } from "@/components/dark-by-default";
import { ThemeToggle } from "@/components/theme-toggle";
import { getCurrentProfile } from "@/lib/auth/profile";
import { listDislikedIds, listLikedIds } from "@/lib/likes/store";
import { getPlanForAccount } from "@/lib/billing/subscription";
import { listPlaylists } from "@/lib/playlists/store";
import { getOrigin } from "@/lib/origin";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (!profile.onboardingComplete) redirect("/onboarding");

  // The plan and origin are for the "Create a room" wizard (plan gating + share URLs).
  const [currentPlan, origin, likedIds, dislikedIds, playlists] = await Promise.all([
    getPlanForAccount(profile.id),
    getOrigin(),
    listLikedIds(profile.id),
    listDislikedIds(profile.id),
    listPlaylists(profile.id),
  ]);

  const isBusiness = profile.accountType === "business";
  const displayName = isBusiness
    ? (profile.business?.businessName ?? profile.fullName)
    : profile.fullName;
  const secondary = isBusiness
    ? (profile.business?.industry ?? "Business")
    : "Individual";

  const profileMenu = (
    <ProfileMenu
      name={displayName}
      secondary={secondary}
      email={profile.email}
      accountType={profile.accountType}
      avatarKey={profile.avatarKey}
      variant="compact"
    />
  );

  return (
    <LikesProvider initialLikedIds={likedIds} initialDislikedIds={dislikedIds}>
    <PlayerProvider>
      <NotificationProvider viewerId={profile.id}>
      <LiveProvider>
      <div data-listener-shell className="min-h-svh bg-background text-foreground md:h-svh md:min-h-0 md:overflow-hidden md:bg-(--canvas)">
        <DarkByDefault />
        <Sidebar likedCount={likedIds.length} playlists={playlists} genres={profile.genrePreferences} />

        <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-background/85 px-4 backdrop-blur-xl md:hidden">
          <div className="flex items-center gap-1.5">
            <MobileSidebar
              name={displayName}
              secondary={secondary}
              accountType={profile.accountType}
              avatarKey={profile.avatarKey}
              currentPlan={currentPlan}
              origin={origin}
            />
            <Link href="/dashboard" aria-label="Tazama, dashboard">
              <Logo />
            </Link>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle className="text-muted-foreground hover:bg-muted hover:text-foreground" />
            {profileMenu}
          </div>
        </header>

        <DashboardMain
          actions={
            <>
              <CreateRoomButton
                accountType={profile.accountType}
                currentPlan={currentPlan}
                origin={origin}
                className="h-10 w-auto rounded-full px-4"
              />
              <ThemeToggle className="rounded-full bg-muted text-foreground hover:bg-foreground/15" />
              {profileMenu}
            </>
          }
        >
          {children}
        </DashboardMain>

        <NowPlayingBar />
        <NowPlayingPanel />
        <MobileBottomNav />
      </div>
      </LiveProvider>
      </NotificationProvider>
    </PlayerProvider>
    </LikesProvider>
  );
}
