import type { NetworkStatus } from "@/lib/network/audience";
import { cn } from "@/lib/utils";

const DOT: Record<NetworkStatus, string> = {
  Live: "bg-emerald-500",
  Scheduled: "bg-blue-500",
  "Waiting for approval": "bg-amber-500",
  Paused: "bg-muted-foreground",
  Declined: "bg-destructive",
  "Budget used": "bg-muted-foreground",
  Ended: "bg-muted-foreground",
};

export function NetworkStatusPill({ status }: { status: NetworkStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-medium whitespace-nowrap text-foreground">
      <span className={cn("size-1.5 rounded-full", DOT[status])} />
      {status}
    </span>
  );
}
