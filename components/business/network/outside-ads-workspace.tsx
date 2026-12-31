"use client";

import * as React from "react";
import { toast } from "sonner";

import { decideOutsideAd, saveHostSettings } from "@/app/business/advertisements/outside-ads/actions";
import { formatClock, formatCount, formatKes, formatShortDate } from "@/components/business/advertisements/format";
import { CreativePreview } from "@/components/business/network/creative-preview";
import { NetworkStatusPill } from "@/components/business/network/network-status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DAY_LABELS } from "@/lib/network/audience";
import type { HostRequest, HostSettings } from "@/lib/network/queries";

export function HostSettingsForm({ settings, defaultCpm, bookable, canEdit }: { settings: HostSettings; defaultCpm: number; bookable: number; canEdit: boolean }) {
  const [saved, setSaved] = React.useState(settings);
  const [price, setPrice] = React.useState(String(settings.cpm ?? defaultCpm));
  const [pending, startTransition] = React.useTransition();
  const save = (next: HostSettings, done: string) =>
    startTransition(async () => {
      const result = await saveHostSettings(next);
      if (!result.ok) return void toast.error(result.error);
      setSaved(next);
      toast.success(done);
    });

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Label htmlFor="outside-ads" className="text-base font-semibold">Let advertisers book your screens</Label>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {saved.enabled
              ? `${formatCount(bookable)} ${bookable === 1 ? "screen" : "screens"} can be booked. A screen counts once it has connected and allows ads.`
              : "Off. No outside ad plays, including ones you approved."}
          </p>
        </div>
        <Switch
          id="outside-ads"
          checked={saved.enabled}
          disabled={!canEdit || pending}
          onCheckedChange={(enabled) => save({ ...saved, enabled }, enabled ? "Advertisers can book your screens." : "Outside ads are off.")}
        />
      </div>
      {saved.enabled && (
        <div className="mt-5 grid gap-6 border-t border-border pt-5 md:grid-cols-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save({ ...saved, cpm: Number(price) }, "Price saved. It applies to new bookings.");
            }}
          >
            <Label htmlFor="price">Price for 1,000 views (KES)</Label>
            <div className="mt-1.5 flex gap-2">
              <Input id="price" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} disabled={!canEdit} className="max-w-40" required />
              <Button type="submit" variant="outline" className="h-11 px-4" disabled={!canEdit || pending || Number(price) === (saved.cpm ?? defaultCpm)}>Save price</Button>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">A price set on a single screen in Inventory is used instead for that screen.</p>
          </form>
          <div className="flex items-start justify-between gap-4">
            <div>
              <Label htmlFor="auto-approve">Approve every ad automatically</Label>
              <p className="mt-1 text-sm text-muted-foreground">Ads start without you seeing them first. You can still stop any of them.</p>
            </div>
            <Switch
              id="auto-approve"
              checked={saved.autoApprove}
              disabled={!canEdit || pending}
              onCheckedChange={(autoApprove) => save({ ...saved, autoApprove }, autoApprove ? "New ads are approved automatically." : "You approve each ad.")}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function whenText(r: HostRequest): string {
  const days = r.days.length === 7 ? "every day" : r.days.map((d) => DAY_LABELS[d]).join(", ");
  return `${formatShortDate(r.startDate)} – ${formatShortDate(r.endDate)}, ${days}, ${formatClock(r.activeStart)} – ${formatClock(r.activeEnd)}, every ${r.frequencyMinutes} minutes`;
}

function useDecide() {
  const [pending, startTransition] = React.useTransition();
  const decide = (campaignId: string, decision: "approved" | "declined", done: string) =>
    startTransition(async () => {
      const result = await decideOutsideAd({ campaignId, decision });
      if (result.ok) toast.success(done);
      else toast.error(result.error);
    });
  return { pending, decide };
}

export function PendingAds({ requests, canEdit }: { requests: HostRequest[]; canEdit: boolean }) {
  const { pending, decide } = useDecide();
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-foreground">Waiting for you</h2>
      {requests.map((r) => (
        <article key={r.campaignId} aria-label={r.name} className="grid gap-5 rounded-2xl border border-border bg-card p-5 md:grid-cols-[18rem_minmax(0,1fr)]">
          <CreativePreview creative={r.creative} controls />
          <div className="flex flex-col">
            <p className="text-sm text-muted-foreground">{r.brand}</p>
            <h3 className="text-lg font-semibold text-foreground">{r.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{whenText(r)}</p>
            <p className="mt-4 text-sm text-foreground">
              <span className="font-mono text-2xl font-semibold tabular-nums">{formatKes(r.estEarnings)}</span> estimated for you, from {formatCount(r.screens)}{" "}
              {r.screens === 1 ? "screen" : "screens"}
            </p>
            {canEdit && (
              <div className="mt-auto flex gap-2 pt-5">
                <Button variant="brand" size="lg" disabled={pending} onClick={() => decide(r.campaignId, "approved", "Approved. It plays on your screens from its first day.")}>Approve</Button>
                <Button variant="outline" size="lg" disabled={pending} onClick={() => decide(r.campaignId, "declined", "Declined. It won't play on your screens.")}>Decline</Button>
              </div>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}

export function DecidedAds({ requests, canEdit }: { requests: HostRequest[]; canEdit: boolean }) {
  const { pending, decide } = useDecide();
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-foreground">Ads on your screens</h2>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {requests.map((r) => {
          const over = r.status === "Ended" || r.status === "Budget used";
          return (
            <li key={r.campaignId} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
              <CreativePreview creative={r.creative} className="w-24 shrink-0 rounded-lg" />
              <div className="min-w-40 flex-1">
                <p className="font-medium text-foreground">{r.name}</p>
                <p className="text-sm text-muted-foreground">{r.brand}, until {formatShortDate(r.endDate)}</p>
              </div>
              <NetworkStatusPill status={r.status} />
              <p className="w-36 text-right text-sm text-muted-foreground">
                <span className="block font-mono font-semibold text-foreground tabular-nums">{formatKes(r.earned.cost)}</span>
                {formatCount(r.earned.plays)} {r.earned.plays === 1 ? "play" : "plays"}
              </p>
              {canEdit && !over && (
                <Button
                  variant="ghost"
                  disabled={pending}
                  onClick={() =>
                    r.approval === "approved"
                      ? decide(r.campaignId, "declined", "Stopped. Screens drop it within about 30 seconds.")
                      : decide(r.campaignId, "approved", "Approved. It plays on your screens from its first day.")
                  }
                >
                  {r.approval === "approved" ? "Stop" : "Approve"}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
