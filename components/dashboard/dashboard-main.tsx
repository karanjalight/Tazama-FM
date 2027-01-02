"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";

import { LivePill, useAwayFromRoom } from "@/components/live-room/live-bar";
import { usePlayer } from "@/components/player/player-provider";
import { cn } from "@/lib/utils";

/**
 * The dashboard content area. On desktop it's a rounded panel that scrolls on
 * its own between the sidebar, the player bar and (on xl, when open) the
 * Now Playing panel; on mobile the page itself scrolls.
 *
 * Chats and live rooms are app-like fixed-height views (each works out an exact
 * height and scrolls its own panes), so they get no padding.
 */
export function DashboardMain({ actions, children }: { actions: React.ReactNode; children: React.ReactNode }) {
  const { isQueueOpen, currentTrack, isRoom } = usePlayer();
  const pathname = usePathname() ?? "";
  const isApp = pathname.startsWith("/dashboard/chats") || pathname.startsWith("/dashboard/live/");
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = React.useState(false);

  // The panel outlives each page, so a new page has to be sent to the top.
  React.useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div
      ref={scrollRef}
      onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
      className={cn(
        "relative transition-[margin] duration-300 md:mt-2 md:mr-2 md:ml-74 md:h-[calc(100svh-6rem)] md:overflow-y-auto md:overscroll-contain md:rounded-xl md:bg-background",
        isQueueOpen && currentTrack && !isRoom && "xl:mr-89",
      )}
    >
      <div className={cn(
          "sticky top-0 z-20 hidden h-16 items-center justify-between gap-4 px-6 transition-colors md:flex lg:px-8",
          // Clear at the top, so a page's header colour reaches the panel's edge.
          scrolled && "bg-background/90 backdrop-blur-xl",
        )}>
        <TopBarStart hideSearch={pathname === "/dashboard/search"} />
        <div className="flex shrink-0 items-center gap-2"><LivePill />{actions}</div>
      </div>
      <main className={cn(isApp ? "p-0" : "px-4 pt-4 pb-44 sm:px-6 md:pt-2 md:pb-12 lg:px-8")}>{children}</main>
    </div>
  );
}

function TopBarStart({ hideSearch }: { hideSearch: boolean }) {
  const router = useRouter();
  const away = useAwayFromRoom() !== null;
  const arrow = "grid size-9 shrink-0 place-items-center rounded-full bg-muted text-foreground transition-colors hover:bg-foreground/15";
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <button type="button" aria-label="Back" onClick={() => router.back()} className={arrow}>
        <ChevronLeft className="size-5" />
      </button>
      <button type="button" aria-label="Forward" onClick={() => router.forward()} className={arrow}>
        <ChevronRight className="size-5" />
      </button>
      {!hideSearch && (
        <form
          role="search"
          // The way back to a live room needs the space on a narrow screen; Search is in the sidebar too.
          className={cn("relative ml-1 w-full max-w-96", away && "max-lg:hidden")}
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
            router.push(q ? `/dashboard/search?q=${encodeURIComponent(q)}` : "/dashboard/search");
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            name="q"
            aria-label="Search songs, artists or rooms"
            placeholder="What do you want to play?"
            className="h-10 w-full rounded-full bg-muted pr-4 pl-11 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground"
          />
        </form>
      )}
    </div>
  );
}
