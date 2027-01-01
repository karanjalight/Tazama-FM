"use client";

import * as React from "react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

/** Follow or unfollow. Following an artist also steers what gets recommended. */
export function FollowButton({ slug, name, initial, className }: { slug: string; name: string; initial: boolean; className?: string }) {
  const [following, setFollowing] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);

  async function toggle() {
    const next = !following;
    setFollowing(next);
    setBusy(true);
    const res = await fetch("/api/artists/follow", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, follow: next }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setFollowing(!next);
      toast.error("That didn’t save. Please try again.");
    } else if (next) toast.success(`You’ll hear more of ${name}.`);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={following}
      aria-label={`Follow ${name}`}
      className={cn("h-10 rounded-full border px-5 text-sm font-bold transition-colors", following ? "border-white bg-white text-black" : "border-white/50 text-white hover:border-white", className)}
    >
      {following ? "Following" : "Follow"}
    </button>
  );
}
