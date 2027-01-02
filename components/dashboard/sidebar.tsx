"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Library, Plus } from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { Cover } from "@/components/cover";
import { useLive } from "@/components/live-room/live-provider";
import { useActivityCount, useChatsUnreadCount } from "@/components/notifications/notification-provider";
import { genreLabel } from "@/lib/genres";
import type { PlaylistSummary } from "@/lib/playlists/types";
import { posterGradient } from "@/lib/poster-colors";
import { cn } from "@/lib/utils";
import { dashboardNav, isNavActive } from "./nav-items";

const PANEL = "rounded-xl bg-background";
/** The library panel and the account menu lead to these. */
const ELSEWHERE = new Set(["/dashboard/library", "/dashboard/playlists", "/dashboard/settings"]);

/** Desktop: places to go on top, the listener's own music underneath. */
export function Sidebar({ likedCount, playlists, genres }: { likedCount: number; playlists: PlaylistSummary[]; genres: string[] }) {
  const pathname = usePathname() ?? "";
  const { live } = useLive();
  const badges: Record<string, number> = { "/dashboard/chats": useChatsUnreadCount(), "/dashboard/people": useActivityCount() };

  return (
    <aside className="fixed top-2 bottom-22 left-2 z-30 hidden w-70 flex-col gap-2 md:flex">
      <div className={cn(PANEL, "px-3 pt-4 pb-3")}>
        <Link href="/dashboard" aria-label="Tazama, dashboard" className="mb-3 ml-2 inline-flex">
          <Logo />
        </Link>
        <nav aria-label="Dashboard">
          {dashboardNav.filter((item) => !ELSEWHERE.has(item.href)).map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item, pathname);
            const badge = badges[item.href] ?? 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-4 rounded-md px-3 py-2 text-[15px] font-semibold transition-colors",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-5" strokeWidth={active ? 2.6 : 2} />
                <span className="flex-1">{item.label}</span>
                {item.href === "/dashboard/live" && live?.status === "in" && <span role="img" aria-label="You’re live" className="mr-1.5 size-2 rounded-full bg-brand" />}
                {badge > 0 && (
                  <span aria-label={`${badge} new`} className="grid min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[11px] leading-5 font-semibold text-white">
                    {badge > 9 ? "9+" : badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <section aria-label="Your library" className={cn(PANEL, "flex min-h-0 flex-1 flex-col")}>
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <Link
            href="/dashboard/library"
            aria-current={pathname === "/dashboard/library" ? "page" : undefined}
            className="flex items-center gap-3 text-[15px] font-semibold text-muted-foreground transition-colors hover:text-foreground aria-[current]:text-foreground"
          >
            <Library className="size-5" />
            Your Library
          </Link>
          <Link
            href="/dashboard/chat"
            aria-label="Make a playlist with the concierge"
            className="grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Plus className="size-5" />
          </Link>
        </div>
        <ul className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          <LibraryRow
            href="/dashboard/liked"
            pathname={pathname}
            title="Liked Songs"
            detail={`Playlist, ${likedCount} ${likedCount === 1 ? "song" : "songs"}`}
            art={
              <span className="grid size-12 place-items-center rounded-md bg-linear-135 from-brand to-orange-400 text-white">
                <Heart className="size-5 fill-current" />
              </span>
            }
          />
          {playlists.map((p) => (
            <LibraryRow
              key={p.id}
              href={`/dashboard/playlists/${p.id}`}
              pathname={pathname}
              title={p.name}
              detail={`Playlist, ${p.trackCount} ${p.trackCount === 1 ? "song" : "songs"}`}
              art={<Cover title={p.name} src={p.cover ?? undefined} sizes="48px" className="size-12 rounded-md" />}
            />
          ))}
          {genres.map((g) => (
            <LibraryRow
              key={g}
              href={`/dashboard/browse/${g}`}
              pathname={pathname}
              title={genreLabel(g)}
              detail="Your genre"
              art={
                <span className="grid size-12 place-items-center rounded-md text-lg font-extrabold text-white" style={{ background: posterGradient(g) }}>
                  {genreLabel(g)[0]}
                </span>
              }
            />
          ))}
        </ul>
      </section>
    </aside>
  );
}

function LibraryRow({ href, pathname, title, detail, art }: { href: string; pathname: string; title: string; detail: string; art: React.ReactNode }) {
  const active = pathname === href;
  return (
    <li>
      <Link href={href} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-card", active && "bg-muted")}>
        <span aria-hidden="true" className="shrink-0">{art}</span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-medium text-foreground">{title}</span>
          <span className="block truncate text-sm text-muted-foreground">{detail}</span>
        </span>
      </Link>
    </li>
  );
}
