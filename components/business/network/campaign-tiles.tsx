import Link from "next/link";

import { formatCount, formatKes } from "@/components/business/advertisements/format";
import { CreativePreview } from "@/components/business/network/creative-preview";
import { NetworkStatusPill } from "@/components/business/network/network-status-pill";
import type { LedgerRow, NetworkCampaign } from "@/lib/network/queries";

export function CampaignTiles({ campaigns, totals }: { campaigns: NetworkCampaign[]; totals: LedgerRow[] }) {
  const byId = new Map(totals.map((t) => [t.key, t]));
  return (
    <ul className="grid gap-x-5 gap-y-7 sm:grid-cols-2 xl:grid-cols-3">
      {campaigns.map((c) => (
        <li key={c.id}>
          <Link href={`/business/campaigns/${c.id}`} className="group block">
            <div className="overflow-hidden rounded-3xl">
              <CreativePreview creative={c.creative} className="w-full rounded-3xl transition-transform duration-300 group-hover:scale-[1.02]" />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="truncate font-semibold text-foreground">{c.name}</p>
              <NetworkStatusPill status={c.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {formatCount(byId.get(c.id)?.views ?? 0)} est. views, {formatKes(c.spent)} of {formatKes(c.budget)}
            </p>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${formatKes(c.spent)} of ${formatKes(c.budget)} used`}>
              <div className="h-full rounded-full bg-violet-500" style={{ width: `${c.budget > 0 ? Math.min(100, (c.spent / c.budget) * 100) : 0}%` }} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
