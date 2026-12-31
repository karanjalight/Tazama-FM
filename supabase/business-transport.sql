-- =============================================================================
-- Tazama — Public transport (saccos)
--
-- A vehicle IS a `branches` row (own room, screens, QR, playback, ads), plus one
-- `transport_vehicles` row holding what only a vehicle has. Nothing that venues
-- use changes.
--
-- 1. transport_routes   — the sacco's routes.
-- 2. transport_vehicles — plate, type, seats and route for a branch.
-- 3. vehicle_rides      — one row per passenger phone, vehicle and day: what they
--                         want to hear, and when they were last on board.
--
-- Paste into the Supabase SQL editor. Safe to re-run: it is idempotent.
-- Run after every other business-*.sql file, business-pair-requests.sql included.
-- =============================================================================

create table if not exists public.transport_routes (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.business_profiles (id) on delete cascade,
  code        text not null,              -- "46", "111"
  origin      text not null,
  destination text not null,
  created_at  timestamptz not null default now(),
  unique (business_id, code)
);

create table if not exists public.transport_vehicles (
  branch_id    uuid primary key references public.branches (id) on delete cascade,
  business_id  uuid not null references public.business_profiles (id) on delete cascade,
  route_id     uuid references public.transport_routes (id) on delete set null,
  plate        text not null,             -- normalised by lib/transport/fleet-rules.ts
  vehicle_type text not null,
  seats        integer not null check (seats between 1 and 120),
  created_at   timestamptz not null default now(),
  unique (business_id, plate)
);
create index if not exists transport_vehicles_route_idx on public.transport_vehicles (route_id);

create table if not exists public.vehicle_rides (
  branch_id     uuid not null references public.branches (id) on delete cascade,
  actor_id      text not null,            -- profile id or "guest-<uuid>"
  ride_date     date not null,            -- Kenyan day (FLEET_TIMEZONE)
  genres        text[] not null default '{}',
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  primary key (branch_id, actor_id, ride_date)
);
create index if not exists vehicle_rides_seen_idx on public.vehicle_rides (branch_id, last_seen_at desc);

-- Passengers counted in the database: a busy fleet has far more rides than the
-- API's row limit, so summing rows in the app would silently under-count.
create or replace function public.vehicle_ride_stats(p_branches uuid[], p_from date)
returns table (branch_id uuid, ride_date date, passengers integer)
language sql stable security definer set search_path = public as $$
  select r.branch_id, r.ride_date, count(*)::integer
  from public.vehicle_rides r
  where r.branch_id = any (p_branches) and r.ride_date >= p_from
  group by r.branch_id, r.ride_date
$$;

create or replace function public.vehicle_genre_stats(p_branches uuid[], p_from date)
returns table (genre text, passengers integer)
language sql stable security definer set search_path = public as $$
  select g.genre, count(*)::integer
  from public.vehicle_rides r cross join lateral unnest(r.genres) as g(genre)
  where r.branch_id = any (p_branches) and r.ride_date >= p_from
  group by g.genre
  order by count(*) desc, g.genre
$$;

revoke all on function public.vehicle_ride_stats(uuid[], date) from public, anon, authenticated;
revoke all on function public.vehicle_genre_stats(uuid[], date) from public, anon, authenticated;
grant execute on function public.vehicle_ride_stats(uuid[], date) to service_role;
grant execute on function public.vehicle_genre_stats(uuid[], date) to service_role;

-- ── RLS ── writes go through the service role, scoped in app code.
alter table public.transport_routes   enable row level security;
alter table public.transport_vehicles enable row level security;
-- No policies on vehicle_rides: rider ids and tastes are never client-readable.
alter table public.vehicle_rides      enable row level security;

drop policy if exists "transport_routes_select" on public.transport_routes;
create policy transport_routes_select on public.transport_routes
  for select using (public.is_business_member(business_id, auth.uid()));

drop policy if exists "transport_vehicles_select" on public.transport_vehicles;
create policy transport_vehicles_select on public.transport_vehicles
  for select using (public.is_business_staff(business_id, auth.uid(), branch_id));
