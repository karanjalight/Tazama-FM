-- =============================================================================
-- Tazama — Ad network: advertisers book screens on other businesses
--
-- An advertiser's campaign is an ordinary `campaigns` row plus:
--
-- 1. ad_network_hosts    — a sacco or venue that lets outside ads on its screens.
-- 2. network_campaigns   — the campaign's targeting, forecast and running spend.
-- 3. network_dispatches  — one row per campaign and screen owner: approved or not.
-- 4. network_bookings    — the screens booked, each at its price on that day.
-- 5. network_charges     — the ledger: one row per ad played to the end on a screen.
--
-- No money moves here. The ledger is what an invoice or a payout is made from.
--
-- Paste into the Supabase SQL editor. Safe to re-run: it is idempotent.
-- Run after business-ad-serving.sql and business-transport.sql.
-- =============================================================================

create table if not exists public.ad_network_hosts (
  business_id  uuid primary key references public.business_profiles (id) on delete cascade,
  enabled      boolean not null default false,
  auto_approve boolean not null default false,
  cpm          numeric check (cpm is null or cpm between 1 and 1000000), -- KES per 1,000 views; null = app default
  updated_at   timestamptz not null default now()
);

create table if not exists public.network_campaigns (
  campaign_id   uuid primary key references public.campaigns (id) on delete cascade,
  audience      jsonb not null,             -- lib/network/audience.ts Audience
  days          smallint[] not null,        -- 0 = Monday … 6 = Sunday
  est_views     numeric not null default 0, -- forecast when it was sent
  est_reach_day numeric not null default 0,
  est_cost      numeric not null default 0,
  spent         numeric not null default 0, -- running total of network_charges.cost
  spent_today   numeric not null default 0, -- the part of it from spent_on, for pacing
  spent_on      date,
  created_at    timestamptz not null default now()
);

create table if not exists public.network_dispatches (
  campaign_id      uuid not null references public.campaigns (id) on delete cascade,
  host_business_id uuid not null references public.business_profiles (id) on delete cascade,
  status           text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  screens          integer not null,
  est_views        numeric not null default 0,
  est_earnings     numeric not null default 0,
  created_at       timestamptz not null default now(),
  decided_at       timestamptz,
  primary key (campaign_id, host_business_id)
);
create index if not exists network_dispatches_host_idx on public.network_dispatches (host_business_id, status);

create table if not exists public.network_bookings (
  campaign_id      uuid not null references public.campaigns (id) on delete cascade,
  device_id        uuid not null references public.branch_devices (id) on delete cascade,
  host_business_id uuid not null references public.business_profiles (id) on delete cascade,
  cpm              numeric not null check (cpm >= 0),
  primary key (campaign_id, device_id)
);
create index if not exists network_bookings_device_idx on public.network_bookings (device_id);

-- Device, branch and break are plain ids, so removing a screen keeps its history.
-- The campaign reference has no cascade: a campaign that owes money can't vanish.
create table if not exists public.network_charges (
  id               bigint generated always as identity primary key,
  campaign_id      uuid not null references public.campaigns (id),
  host_business_id uuid not null,
  ad_break_id      uuid not null,
  device_id        uuid not null,
  branch_id        uuid not null,
  played_at        timestamptz not null,
  views            numeric not null,
  reach            numeric not null,
  cost             numeric not null,
  unique (ad_break_id, device_id)
);
create index if not exists network_charges_campaign_idx on public.network_charges (campaign_id, played_at);
create index if not exists network_charges_host_idx on public.network_charges (host_business_id, played_at);

-- Every screen an advertiser can book right now. Returned as one JSON value
-- because the API cuts long row sets off without saying so.
create or replace function public.network_inventory()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'device_id', d.id,
    'room_id', r.id,
    'host_id', h.business_id,
    'host_name', p.business_name,
    'industry', p.industry,
    'is_vehicle', v.branch_id is not null,
    'city', nullif(trim(b.city), ''),
    'route_code', t.code,
    'route_origin', t.origin,
    'route_destination', t.destination,
    'capacity', r.capacity,
    'room_type', r.room_type,
    'room_screens', (select count(*) from public.branch_devices x
                      where x.device_kind = 'screen' and coalesce(x.room_id, b.room_id) = r.id and x.branch_id = b.id),
    'cpm', coalesce(d.ad_cpm, h.cpm)
  )), '[]'::jsonb)
  from public.ad_network_hosts h
  join public.business_profiles p on p.id = h.business_id
  join public.branches b on b.business_id = h.business_id and b.archived_at is null and b.allow_ads
  join public.branch_devices d on d.branch_id = b.id and d.device_kind = 'screen' and d.ads_enabled
    and d.last_seen_at is not null                    -- a screen that never connected can't play anything
  join public.rooms r on r.id = coalesce(d.room_id, b.room_id) and r.branch_id = b.id
  left join public.transport_vehicles v on v.branch_id = b.id
  left join public.transport_routes t on t.id = v.route_id
  where h.enabled
$$;

-- Books one completed play. Locks the campaign, so screens finishing at the same
-- moment can't push spend past the budget; the campaign ends when it is used up.
create or replace function public.record_network_play(
  p_campaign uuid, p_host uuid, p_break uuid, p_device uuid, p_branch uuid,
  p_played_at timestamptz, p_views numeric, p_reach numeric, p_cost numeric
) returns numeric
language plpgsql security definer set search_path = public as $$
declare
  v_spent numeric;
  v_budget numeric;
  v_cost numeric;
  v_day date := (p_played_at at time zone 'Africa/Nairobi')::date;
begin
  select n.spent, c.budget_amount into v_spent, v_budget
  from public.network_campaigns n join public.campaigns c on c.id = n.campaign_id
  where n.campaign_id = p_campaign
  for update of n;
  if not found then return null; end if;

  v_cost := least(p_cost, greatest(coalesce(v_budget, v_spent + p_cost) - v_spent, 0));
  insert into public.network_charges
    (campaign_id, host_business_id, ad_break_id, device_id, branch_id, played_at, views, reach, cost)
  values (p_campaign, p_host, p_break, p_device, p_branch, p_played_at, p_views, p_reach, v_cost)
  on conflict (ad_break_id, device_id) do nothing;
  if not found then return 0; end if;

  update public.network_campaigns
  set spent = spent + v_cost,
      spent_today = case when spent_on = v_day then spent_today + v_cost else v_cost end,
      spent_on = v_day
  where campaign_id = p_campaign;
  if v_budget is not null and v_spent + v_cost >= v_budget then
    update public.campaigns set status = 'completed' where id = p_campaign and status in ('active', 'paused');
  end if;
  return v_cost;
end
$$;

-- Ledger totals for some campaigns, or for one screen owner. Days are Kenyan days.
create or replace function public.network_report(p_campaigns uuid[], p_host uuid, p_from timestamptz default null)
returns jsonb
language sql stable security definer set search_path = public as $$
  with c as (
    select *, played_at at time zone 'Africa/Nairobi' as local_at
    from public.network_charges
    where (p_campaigns is null or campaign_id = any (p_campaigns))
      and (p_host is null or host_business_id = p_host)
      and (p_campaigns is not null or p_host is not null)
      and (p_from is null or played_at >= p_from)
  )
  select jsonb_build_object(
    'campaigns', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
       select campaign_id as key, count(*) as plays, sum(views) as views, sum(reach) as reach, sum(cost) as cost from c group by campaign_id) x),
    'hosts', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
       select host_business_id as key, count(*) as plays, sum(views) as views, sum(reach) as reach, sum(cost) as cost from c group by host_business_id) x),
    'days', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
       select to_char(local_at, 'YYYY-MM-DD') as key, count(*) as plays, sum(views) as views, sum(reach) as reach, sum(cost) as cost from c group by 1 order by 1) x),
    'hours', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
       select extract(hour from local_at)::int::text as key, count(*) as plays, sum(views) as views, sum(reach) as reach, sum(cost) as cost from c group by 1) x)
  )
$$;

revoke all on function public.network_inventory() from public, anon, authenticated;
revoke all on function public.record_network_play(uuid, uuid, uuid, uuid, uuid, timestamptz, numeric, numeric, numeric) from public, anon, authenticated;
revoke all on function public.network_report(uuid[], uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.network_inventory() to service_role;
grant execute on function public.record_network_play(uuid, uuid, uuid, uuid, uuid, timestamptz, numeric, numeric, numeric) to service_role;
grant execute on function public.network_report(uuid[], uuid, timestamptz) to service_role;

-- ── RLS ── No policies on purpose: these rows span two businesses, so every read
-- and write goes through the service role and is scoped in app code.
alter table public.ad_network_hosts   enable row level security;
alter table public.network_campaigns  enable row level security;
alter table public.network_dispatches enable row level security;
alter table public.network_bookings   enable row level security;
alter table public.network_charges    enable row level security;
