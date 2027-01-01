"use client";

import Link from "next/link";
import { Heart, MessageCircle } from "lucide-react";

import { useActivityCount, useChatsUnreadCount } from "@/components/notifications/notification-provider";
import { cn } from "@/lib/utils";

const TABS = [["feed", "Feed"], ["discover", "Discover"], ["rankings", "Rankings"]] as const;
export type Tab = (typeof TABS)[number][0];

export function PeopleHeader({ tab }: { tab: Tab }) {
  return (
    <header className="flex items-center justify-between gap-4">
      <nav aria-label="People" className="flex items-baseline gap-4 sm:gap-5">
        <h1 className="sr-only">People</h1>
        {TABS.map(([key, label]) => <Link key={key} href={key === "feed" ? "/dashboard/people" : `/dashboard/people?tab=${key}`} aria-current={tab === key ? "page" : undefined} className={cn("text-xl font-extrabold tracking-tight transition-colors sm:text-3xl", tab === key ? "text-foreground" : "text-muted-foreground/70 hover:text-foreground")}>{label}</Link>)}
      </nav>
      <div className="flex gap-1">
        <IconLink href="/dashboard/people/activity" label="Activity" count={useActivityCount()}><Heart className="size-6" /></IconLink>
        <IconLink href="/dashboard/chats" label="Chats" count={useChatsUnreadCount()}><MessageCircle className="size-6 -scale-x-100" /></IconLink>
      </div>
    </header>
  );
}

function IconLink({ href, label, count, children }: { href: string; label: string; count: number; children: React.ReactNode }) {
  return (
    <Link href={href} aria-label={count ? `${label}, ${count} new` : label} className="relative grid size-10 place-items-center rounded-full hover:bg-foreground/8">
      {children}
      {count > 0 && <span aria-hidden="true" className="absolute top-0.5 right-0 grid min-w-4.5 place-items-center rounded-full bg-brand px-1 text-[11px] leading-4.5 font-bold text-white">{count > 9 ? "9+" : count}</span>}
    </Link>
  );
}
