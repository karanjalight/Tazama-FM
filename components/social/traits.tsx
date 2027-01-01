import type { Trait } from "@/lib/social/character";

/** Where someone sits between two ends, for each thing their listening shows. */
export function Traits({ traits, compact }: { traits: Trait[]; compact?: boolean }) {
  return (
    <dl className={compact ? "space-y-2" : "space-y-4"}>
      {traits.map((t) => (
        <div key={t.key}>
          <dt className="flex justify-between text-sm font-medium"><span>{t.label}</span><span className="tabular-nums opacity-70">{t.value}</span></dt>
          <dd>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-current/15"><div className="h-full rounded-full bg-current" style={{ width: `${Math.max(4, t.value)}%` }} /></div>
            {!compact && <p className="mt-1 flex justify-between text-xs opacity-60"><span>{t.low}</span><span>{t.high}</span></p>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
