import Link from "next/link";

import { formatCount, formatKes, formatShortDate } from "@/components/business/advertisements/format";
import { CreativePreview } from "@/components/business/network/creative-preview";
import { NetworkStatusPill } from "@/components/business/network/network-status-pill";
import type { LedgerRow, NetworkCampaign } from "@/lib/network/queries";

export function CampaignList({ campaigns, totals }: { campaigns: NetworkCampaign[]; totals: LedgerRow[] }) {
  const byId = new Map(totals.map((t) => [t.key, t]));
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
      {campaigns.map((c) => {
        const t = byId.get(c.id);
        return (
          <li key={c.id}>
            <Link href={`/business/campaigns/${c.id}`} className="grid items-center gap-x-6 gap-y-3 px-5 py-4 transition-colors hover:bg-muted/40 md:grid-cols-[minmax(0,1fr)_auto_22rem]">
              <div className="flex min-w-0 items-center gap-4">
                <CreativePreview creative={c.creative} className="w-24 shrink-0 rounded-lg" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{c.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatShortDate(c.startDate)} – {formatShortDate(c.endDate)}, {formatCount(c.screens)} {c.screens === 1 ? "screen" : "screens"}
                  </p>
                </div>
              </div>
              <NetworkStatusPill status={c.status} />
              <dl className="grid grid-cols-3 gap-3 text-sm">
                <Cell label="Plays" value={formatCount(t?.plays ?? 0)} />
                <Cell label="Est. views" value={formatCount(t?.views ?? 0)} />
                <Cell label={`of ${formatKes(c.budget)}`} value={formatKes(c.spent)} />
              </dl>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono font-semibold text-foreground tabular-nums">{value}</dd>
    </div>
  );
}
