"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BusFront, Store, UploadCloud } from "lucide-react";
import { toast } from "sonner";

import { launchCampaign } from "@/app/business/campaigns/actions";
import { formatClock } from "@/components/business/advertisements/format";
import { uploadAd } from "@/components/business/advertisements/upload-ad";
import { CreativePreview } from "@/components/business/network/creative-preview";
import { ForecastPanel } from "@/components/business/network/forecast-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { ContentItem } from "@/lib/business/content-queries";
import {
  ALL_DAYS,
  DAY_LABELS,
  EVERYONE,
  TIME_PRESETS,
  audienceOptions,
  forecast,
  matchesAudience,
  type AudienceOption,
  type NetworkRoom,
} from "@/lib/network/audience";
import { cn } from "@/lib/utils";

const CARD = "rounded-2xl border border-border bg-card p-5 sm:p-6";
const FREQUENCIES = [10, 15, 30, 60];
const plusDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function CampaignBuilder({ rooms, ads: initialAds, today }: { rooms: NetworkRoom[]; ads: ContentItem[]; today: string }) {
  const router = useRouter();
  const [ads, setAds] = React.useState(initialAds);
  const [name, setName] = React.useState("");
  const [creativeId, setCreativeId] = React.useState<string | null>(null);
  const [displaySeconds, setDisplaySeconds] = React.useState(15);
  const [audience, setAudience] = React.useState(EVERYONE);
  const [startDate, setStartDate] = React.useState(today);
  const [endDate, setEndDate] = React.useState(plusDays(today, 13));
  const [days, setDays] = React.useState(ALL_DAYS);
  const [activeStart, setActiveStart] = React.useState<string>(TIME_PRESETS[0].start);
  const [activeEnd, setActiveEnd] = React.useState<string>(TIME_PRESETS[0].end);
  const [frequencyMinutes, setFrequency] = React.useState(15);
  const [budgetText, setBudgetText] = React.useState("20000");
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [sending, startSending] = React.useTransition();
  const fileRef = React.useRef<HTMLInputElement>(null);

  const options = React.useMemo(() => audienceOptions(rooms), [rooms]);
  const budget = Number(budgetText) || 0;
  const matched = React.useMemo(() => rooms.filter((r) => matchesAudience(r, audience)), [rooms, audience]);
  const plan = { startDate, endDate, days, activeStart, activeEnd, frequencyMinutes, budget };
  const total = forecast(matched, plan);
  const creative = ads.find((a) => a.id === creativeId) ?? null;

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    const result = await uploadAd(file, file.name.replace(/\.[^.]+$/, ""));
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!result.ok) return void toast.error(result.error);
    setAds((list) => [result.item, ...list]);
    setCreativeId(result.item.id);
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!creativeId) return setError("Add your ad first.");
    setError("");
    startSending(async () => {
      const result = await launchCampaign({ name, creativeId, displaySeconds, audience, ...plan });
      if (result.ok) router.push(`/business/campaigns/${result.id}`);
      else setError(result.error);
    });
  }

  return (
    <form onSubmit={send} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-6">
        <section className={CARD}>
          <h2 className="text-base font-semibold text-foreground">Your ad</h2>
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="campaign-name">Campaign name</Label>
            <Input id="campaign-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="January offer" maxLength={120} required />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3" role="group" aria-label="Choose an ad">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="flex aspect-video flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-input text-sm font-medium text-foreground transition-colors hover:bg-muted/40 disabled:opacity-60"
            >
              <UploadCloud className="size-5 text-muted-foreground" />
              {uploading ? "Uploading…" : "Upload an ad"}
            </button>
            {ads.map((ad) => (
              <button
                key={ad.id}
                type="button"
                aria-pressed={ad.id === creativeId}
                onClick={() => setCreativeId(ad.id)}
                className={cn("min-w-0 rounded-xl text-left ring-offset-2 ring-offset-card", ad.id === creativeId && "ring-2 ring-brand")}
              >
                <span aria-hidden className="block"><CreativePreview creative={ad} /></span>
                <span className="block truncate px-2 py-1.5 text-xs font-medium text-foreground">{ad.title}</span>
              </button>
            ))}
          </div>
          <input
            ref={fileRef}
            type="file"
            aria-label="Ad file"
            accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp,image/gif,audio/mpeg"
            className="hidden"
            onChange={(e) => upload(e.target.files?.[0])}
          />
          <p className="mt-3 text-sm text-muted-foreground">A video up to 200 MB, or an image up to 20 MB. Landscape (16:9) fills the screen.</p>
          {creative?.contentType === "image" && (
            <div className="mt-4 flex items-center gap-3">
              <Label htmlFor="display-seconds">Show it for</Label>
              <Input id="display-seconds" type="number" min={5} max={60} value={displaySeconds} onChange={(e) => setDisplaySeconds(Math.round(Number(e.target.value)))} className="w-20" />
              <span className="text-sm text-muted-foreground">seconds</span>
            </div>
          )}
        </section>

        <section className={CARD}>
          <h2 className="text-base font-semibold text-foreground">Who sees it</h2>
          <div className="mt-4 divide-y divide-border">
            <PlaceGroup
              id="vehicles"
              icon={BusFront}
              title="Matatus and buses"
              detail="Passengers on their commute"
              checked={audience.vehicles}
              onChange={(vehicles) => setAudience({ ...audience, vehicles })}
            >
              <Chips label="Routes" all="All routes" options={options.routes} picked={audience.routes} onChange={(routes) => setAudience({ ...audience, routes })} />
            </PlaceGroup>
            <PlaceGroup
              id="venues"
              icon={Store}
              title="Restaurants and venues"
              detail="Guests eating, drinking or waiting"
              checked={audience.venues}
              onChange={(venues) => setAudience({ ...audience, venues })}
            >
              <Chips label="Type of place" all="All types" options={options.industries} picked={audience.industries} onChange={(industries) => setAudience({ ...audience, industries })} />
              <Chips label="Town" all="All towns" options={options.cities} picked={audience.cities} onChange={(cities) => setAudience({ ...audience, cities })} />
            </PlaceGroup>
          </div>
        </section>

        <section className={CARD}>
          <h2 className="text-base font-semibold text-foreground">When it runs</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="start-date">First day</Label>
              <Input id="start-date" type="date" min={today} value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="end-date">Last day</Label>
              <Input id="end-date" type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Days">
            {DAY_LABELS.map((label, i) => (
              <Chip key={label} on={days.includes(i)} onClick={() => setDays(toggle(days, i).sort())}>{label}</Chip>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Time of day">
            {TIME_PRESETS.map((t) => (
              <Chip
                key={t.label}
                on={activeStart === t.start && activeEnd === t.end}
                onClick={() => {
                  setActiveStart(t.start);
                  setActiveEnd(t.end);
                }}
              >
                {t.label}
                <span className="ml-1.5 font-normal opacity-70">{formatClock(t.start).replace(":00", "")} – {formatClock(t.end).replace(":00", "")}</span>
              </Chip>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Label htmlFor="active-start">Between</Label>
            <Input id="active-start" type="time" value={activeStart} onChange={(e) => setActiveStart(e.target.value)} className="w-32" required />
            <Label htmlFor="active-end">and</Label>
            <Input id="active-end" type="time" value={activeEnd} onChange={(e) => setActiveEnd(e.target.value)} className="w-32" required />
          </div>
        </section>

        <section className={CARD}>
          <h2 className="text-base font-semibold text-foreground">Budget</h2>
          <div className="mt-4 max-w-xs space-y-1.5">
            <Label htmlFor="budget">Most you want to spend (KES)</Label>
            <Input id="budget" inputMode="numeric" value={budgetText} onChange={(e) => setBudgetText(e.target.value.replace(/\D/g, ""))} required />
          </div>
          <p className="mt-5 text-sm font-medium text-foreground">Each screen plays it</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="How often">
            {FREQUENCIES.map((m) => (
              <Chip key={m} on={frequencyMinutes === m} onClick={() => setFrequency(m)}>{m === 60 ? "Every hour" : `Every ${m} minutes`}</Chip>
            ))}
          </div>
        </section>
      </div>

      <ForecastPanel rooms={matched} plan={plan} total={total}>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" variant="brand" className="h-11 w-full" disabled={sending || uploading || total.screens === 0}>
          {sending ? "Sending…" : "Send to screens"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Each owner approves your ad before it plays. The ad, screens and prices can&apos;t be changed after sending.
        </p>
      </ForecastPanel>
    </form>
  );
}

function PlaceGroup({
  id,
  icon: Icon,
  title,
  detail,
  checked,
  onChange,
  children,
}: {
  id: string;
  icon: typeof Store;
  title: string;
  detail: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="py-5 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <Icon className="size-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <Label htmlFor={`include-${id}`} className="text-[15px]">{title}</Label>
          <p className="text-sm text-muted-foreground">{detail}</p>
        </div>
        <Switch id={`include-${id}`} checked={checked} onCheckedChange={onChange} />
      </div>
      {checked && <div className="mt-4 space-y-4 sm:pl-8">{children}</div>}
    </div>
  );
}

/** Nothing picked means everything, shown as its own chip so it's never a guess. */
function Chips({ label, all, options, picked, onChange }: { label: string; all: string; options: AudienceOption[]; picked: string[]; onChange: (v: string[]) => void }) {
  if (!options.length) return null;
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-sm font-medium text-foreground">{label}</p>
      <div className="flex flex-wrap gap-2">
        <Chip on={picked.length === 0} onClick={() => onChange([])}>{all}</Chip>
        {options.map((o) => (
          <Chip key={o.value} on={picked.includes(o.value)} onClick={() => onChange(toggle(picked, o.value))}>
            {o.label}
            <span className="ml-1.5 font-mono text-xs font-normal opacity-70" title={`${o.screens} screens`}>{o.screens}</span>
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
        on ? "border-foreground bg-foreground text-background" : "border-input text-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
