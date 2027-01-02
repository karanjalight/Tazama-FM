"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, Search, SquarePen } from "lucide-react";

import { useAwayFromRoom } from "@/components/live-room/live-bar";
import { refreshCounts } from "@/components/notifications/notification-provider";
import { NotificationPermissionPrompt } from "@/components/notifications/notification-permission-prompt";
import { Avatar } from "@/components/social/avatar";
import { SOLID } from "@/components/social/pills";
import type { ConversationSummary } from "@/lib/chats/types";
import { createClient } from "@/lib/supabase/client";
import { cn, formatRelativeTime } from "@/lib/utils";
import { ChatAvatar } from "./chat-avatar";
import { NewChat } from "./new-chat";

/** Chats on the left, the open one on the right. Phones show one at a time. */
export function ChatsShell({ chats: first, viewerId, children }: { chats: ConversationSummary[]; viewerId: string; children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const openId = pathname.split("/")[3] ?? null;
  const [chats, setChats] = React.useState(first);
  const [query, setQuery] = React.useState("");
  const [making, setMaking] = React.useState(false);

  const refresh = React.useCallback(async () => {
    const res = await fetch("/api/chats").catch(() => null);
    if (res?.ok) setChats(((await res.json()) as { chats: ConversationSummary[] }).chats);
  }, []);

  // Opening or leaving a chat changes what's unread.
  const before = React.useRef(openId);
  // The way back to a live room makes the player card taller on phones.
  const away = useAwayFromRoom() !== null;
  React.useEffect(() => {
    if (before.current === openId) return;
    before.current = openId;
    const t = setTimeout(() => { void refresh(); refreshCounts(); }, 1200);
    return () => clearTimeout(t);
  }, [openId, refresh]);

  React.useEffect(() => {
    const supabase = createClient();
    const look = () => { if (document.visibilityState === "visible") void refresh(); };
    const live = supabase.channel(`chats-list:${viewerId}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, look).subscribe((s) => { if (s === "SUBSCRIBED") look(); });
    const timer = setInterval(look, 30_000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", look); void supabase.removeChannel(live); };
  }, [viewerId, refresh]);

  const q = query.trim().toLowerCase();
  const shown = chats.filter((c) => !q || [c.name, ...c.people.map((p) => `${p.name} @${p.handle}`)].some((t) => t.toLowerCase().includes(q)));
  const live = [...new Map(chats.filter((c) => c.kind === "dm" && c.people[0]?.last?.live).map((c) => [c.people[0].id, c])).values()];

  return (
    // Phones: less the header, now-playing bar and bottom nav. Wider: the panel, less its top bar.
    <div className={cn("flex md:h-[calc(100svh-10rem)]", away ? "h-[calc(100svh-15.25rem)]" : "h-[calc(100svh-12.5rem)]")}>
      <div className={cn("w-full flex-col border-border md:flex md:w-80 md:shrink-0 md:border-r lg:w-92", openId ? "hidden" : "flex")}>
        <div className="flex items-center gap-1 px-4 pt-4">
          <Link href="/dashboard/people" aria-label="Back to People" className="-ml-2 grid size-9 place-items-center rounded-full hover:bg-foreground/8 md:hidden"><ChevronLeft className="size-6" /></Link>
          <h1 className="flex-1 text-3xl font-extrabold tracking-tight">Chats</h1>
          <button type="button" onClick={() => setMaking(true)} aria-label="New chat" className="grid size-10 place-items-center rounded-full hover:bg-foreground/8"><SquarePen className="size-5.5" /></button>
        </div>
        <div className="px-4 pt-3">
          <NotificationPermissionPrompt />
          {chats.length > 0 && <label className="relative block"><Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats" aria-label="Search chats" className="h-10 w-full rounded-full bg-foreground/8 pr-4 pl-11 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground sm:text-sm" /></label>}
        </div>
        {live.length > 0 && !q && (
          <div className="no-scrollbar flex gap-1 overflow-x-auto px-3 pt-4" aria-label="Listening now">
            {live.map((c) => <Link key={c.id} href={`/dashboard/chats/${c.id}`} className="w-18 shrink-0 text-center"><Avatar person={c.people[0]} className="mx-auto size-14" /><span className="mt-1 block truncate text-xs font-medium">{c.people[0].name.split(" ")[0]}</span><span className="block truncate text-[11px] text-muted-foreground">{c.people[0].last!.title}</span></Link>)}
          </div>
        )}
        <ul className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
          {shown.map((c) => {
            const unread = c.id === openId ? 0 : c.unread;
            const by = c.last && (c.last.mine ? "You: " : c.kind === "group" ? `${c.people.find((p) => p.id === c.last!.by)?.name.split(" ")[0] ?? "Someone"}: ` : "");
            return (
              <li key={c.id}>
                <Link href={`/dashboard/chats/${c.id}`} aria-current={c.id === openId ? "page" : undefined} className="flex items-center gap-3 rounded-xl p-2.5 transition-colors hover:bg-foreground/6 aria-[current]:bg-foreground/8">
                  <ChatAvatar chat={c} className="size-13" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2"><span className={cn("min-w-0 flex-1 truncate text-[15px]", unread ? "font-bold" : "font-semibold")}>{c.name}</span>{c.last && <time dateTime={c.last.at} suppressHydrationWarning className="shrink-0 text-xs text-muted-foreground">{formatRelativeTime(c.last.at).replace(" ago", "")}</time>}</span>
                    <span className="mt-0.5 flex items-center gap-2"><span className={cn("min-w-0 flex-1 truncate text-sm", unread ? "font-semibold text-foreground" : "text-muted-foreground")}>{c.last ? by + c.last.text : "Say hello with a song"}</span>{unread > 0 && <span aria-label={`${unread} unread`} className="grid min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[11px] leading-5 font-bold text-white">{unread > 99 ? "99+" : unread}</span>}</span>
                  </span>
                </Link>
              </li>
            );
          })}
          {!shown.length && (
            <li className="px-6 py-14 text-center">
              <p className="font-bold">{q ? "No chats match" : "No chats yet"}</p>
              {!q && <><p className="mt-1 text-sm text-muted-foreground">Trade songs, send voice notes, or open a room and listen together.</p><button type="button" onClick={() => setMaking(true)} className={cn(SOLID, "mt-5")}>Start a chat</button></>}
            </li>
          )}
        </ul>
      </div>
      <div className={cn("min-w-0 flex-1 flex-col md:flex", openId ? "flex" : "hidden")}>{children}</div>
      {making && <NewChat onClose={() => setMaking(false)} />}
    </div>
  );
}
