-- Tazama: saved searches, YouTube quota, artist stories and follows.
-- Safe to re-run. Run AFTER music-engine.sql.
-- Every table here is written and read by the service role only.

-- 1. YouTube answers, kept so the same search is never paid for twice ------------
create table if not exists public.search_cache (
  query      text primary key,
  hits       jsonb not null,
  fetched_at timestamptz not null default now()
);
alter table public.search_cache enable row level security;

-- 2. YouTube units used per day. The day turns at midnight Pacific, as Google's does
create table if not exists public.youtube_usage (
  day   date primary key,
  units integer not null default 0
);
alter table public.youtube_usage enable row level security;

/** Take units from today's allowance. False, taking nothing, past p_limit. */
create or replace function public.spend_youtube(p_units integer, p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.youtube_usage as u (day, units)
  select (now() at time zone 'America/Los_Angeles')::date, p_units where p_units <= p_limit
  on conflict (day) do update set units = u.units + p_units
    where u.units + p_units <= p_limit;
  get diagnostics n = row_count;
  return n > 0;
end $$;

/** YouTube says the allowance is gone: believe it until tomorrow. */
create or replace function public.youtube_exhausted(p_limit integer)
returns void language sql security definer set search_path = '' as $$
  insert into public.youtube_usage as u (day, units)
  values ((now() at time zone 'America/Los_Angeles')::date, p_limit)
  on conflict (day) do update set units = greatest(u.units, p_limit);
$$;

-- 3. Who each artist is. story is null when nothing reliable was found -------------
create table if not exists public.artists (
  key         text primary key,
  name        text not null,
  description text,
  story       text,
  story_url   text,
  photo_url   text,
  photo_page  text,
  checked_at  timestamptz not null default now()
);
alter table public.artists enable row level security;

-- 4. Artists a listener follows -----------------------------------------------------
create table if not exists public.artist_follows (
  user_id     uuid not null references auth.users (id) on delete cascade,
  artist_key  text not null,
  artist_name text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, artist_key)
);
alter table public.artist_follows enable row level security;

revoke all on function public.spend_youtube(integer, integer) from public, anon, authenticated;
revoke all on function public.youtube_exhausted(integer) from public, anon, authenticated;
grant execute on function public.spend_youtube(integer, integer) to service_role;
grant execute on function public.youtube_exhausted(integer) to service_role;
