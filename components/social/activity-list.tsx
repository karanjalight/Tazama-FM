"use client";

import * as React from "react";
import Link from "next/link";

import { seeActivityAction } from "@/app/dashboard/people/actions";
import { Cover } from "@/components/cover";
import { refreshCounts } from "@/components/notifications/notification-provider";
import type { Activity } from "@/lib/social/types";
import { cn, formatRelativeTime } from "@/lib/utils";
import { Avatar } from "./avatar";
import { FollowButton } from "./buttons";

const SAID = { follow: "started following you.", like: "liked your post.", comment: "commented:", vote: "voted in your battle." };

export function ActivityList({ items }: { items: Activity[] }) {
  React.useEffect(() => { void seeActivityAction().then(refreshCounts, () => {}); }, []);
  if (!items.length) return <div className="py-20 text-center"><p className="text-lg font-bold">All quiet</p><p className="mx-auto mt-1 max-w-72 text-sm text-muted-foreground">Follows, likes, votes and comments land here. Post something to get it going.</p></div>;
  return (
    <ul className="space-y-1">
      {items.map((a) => (
        <li key={a.id} className={cn("flex items-center gap-3 rounded-xl p-2.5", a.fresh && "bg-card")}>
          <Avatar person={a.by} link className="size-12" />
          <p className="min-w-0 flex-1 text-sm"><Link href={`/dashboard/people/${a.by.handle}`} prefetch={false} className="font-semibold hover:underline">{a.by.name}</Link> {SAID[a.kind]}{a.text && <span className="line-clamp-2">“{a.text}”</span>} <time dateTime={a.at} suppressHydrationWarning className="text-muted-foreground">{formatRelativeTime(a.at)}</time></p>
          {a.kind === "follow" ? <FollowButton person={{ ...a.by, followsYou: true }} className="h-8 px-3.5" /> : a.post && <Link href={`/dashboard/people/post/${a.post.id}`} prefetch={false} aria-label="Open the post"><Cover title="Post" src={a.post.image ?? undefined} sizes="48px" className="size-12 rounded-md" /></Link>}
        </li>
      ))}
    </ul>
  );
}
