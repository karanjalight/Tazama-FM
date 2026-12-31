import { EstimateInfo } from "@/components/business/advertisements/estimate-info";
import { formatCount, formatKes } from "@/components/business/advertisements/format";
import { forecast, type CampaignPlan, type NetworkForecast, type NetworkRoom } from "@/lib/network/audience";

const plural = (n: number, one: string, many = `${one}s`) => `${formatCount(n)} ${n === 1 ? one : many}`;

/** What the campaign should do for its budget. Follows every change in the form. */
export function ForecastPanel({ rooms, plan, total, children }: { rooms: NetworkRoom[]; plan: CampaignPlan; total: NetworkForecast; children: React.ReactNode }) {
  const split = (["vehicle", "venue"] as const)
    .map((kind) => ({ kind, f: forecast(rooms.filter((r) => r.kind === kind), { ...plan, budget: Number.MAX_SAFE_INTEGER }) }))
    .filter(({ f }) => f.screens > 0);

  return (
    <aside className="space-y-5 rounded-2xl border border-border bg-card p-5 xl:sticky xl:top-20" aria-label="Forecast">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">What you should get</h2>
        <EstimateInfo />
      </div>
      {total.screens === 0 ? (
        <p className="text-sm text-muted-foreground">No screens match. Turn on another kind of place, or pick fewer filters.</p>
      ) : (
        <>
          <div>
            <p className="font-mono text-4xl font-semibold tracking-tight text-foreground tabular-nums">{formatCount(total.reachPerDay)}</p>
            <p className="mt-1 text-sm text-muted-foreground">people reached a day (estimate)</p>
          </div>
          <dl className="space-y-2.5 border-t border-border pt-4 text-sm">
            <Row label="Screens" value={`${formatCount(total.screens)} at ${plural(total.hosts, "business", "businesses")}`} />
            <Row label="Running for" value={plural(total.days, "day")} />
            <Row label="Plays" value={formatCount(total.plays)} />
            <Row label="Views" value={formatCount(total.views)} />
            <Row label="Cost" value={formatKes(total.cost)} strong />
            <Row label="Per 1,000 views" value={total.views > 0 ? formatKes((total.cost / total.views) * 1000) : "–"} />
          </dl>
          <p className="text-sm text-muted-foreground">
            {total.funded < 1
              ? `Your budget is spread over all ${plural(total.days, "day")} and pays for ${Math.max(1, Math.round(total.funded * 100))}% of the possible plays. Every play would cost ${formatKes(total.cost / total.funded)}.`
              : `Your budget covers the whole campaign, with ${formatKes(plan.budget - total.cost)} left over.`}
          </p>
          {split.length > 1 && (
            <dl className="space-y-2.5 border-t border-border pt-4 text-sm">
              {split.map(({ kind, f }) => (
                <Row key={kind} label={kind === "vehicle" ? "In vehicles" : "In venues"} value={`${formatCount(f.reachPerDay * total.funded)} people a day`} />
              ))}
            </dl>
          )}
        </>
      )}
      <div className="space-y-3 border-t border-border pt-4">{children}</div>
    </aside>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-mono text-base font-semibold text-foreground tabular-nums" : "font-mono text-foreground tabular-nums"}>{value}</dd>
    </div>
  );
}
