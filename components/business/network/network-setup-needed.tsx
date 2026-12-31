import { NETWORK_SCHEMA_HINT } from "@/lib/network/queries";

export function NetworkSetupNeeded() {
  return (
    <section className="rounded-2xl border border-border bg-card p-6">
      <h1 className="text-xl font-semibold text-foreground">One database update to go</h1>
      <p className="mt-2 text-sm text-muted-foreground">{NETWORK_SCHEMA_HINT}</p>
    </section>
  );
}
