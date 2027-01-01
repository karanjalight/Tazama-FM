-- Tazama: music engine (charts, listening signals, what each listener was shown).
-- Safe to re-run. Run AFTER schema.sql, likes.sql, social.sql and ai.sql.
-- Every table here is written and read by the service role only.

-- 1. What we know about each song ---------------------------------------------
alter table public.tracks add column if not exists published_at timestamptz;
alter table public.tracks add column if not exists view_count   bigint;
alter table public.tracks add column if not exists channel_id   text;
alter table public.tracks add column if not exists tags         text[] not null default '{}';
alter table public.tracks add column if not exists stats_at     timestamptz;
create index if not exists tracks_stats_at_idx on public.tracks (stats_at nulls first);

-- 2. How long a song was really listened to (null for plays before this) --------
alter table public.play_history add column if not exists listened_seconds integer;
alter table public.play_history add column if not exists track_seconds    integer;

-- 3. Charts ---------------------------------------------------------------------
create table if not exists public.music_charts (
  region     text not null,
  youtube_id text not null,
  rank       integer not null,
  prev_rank  integer,
  charted_at timestamptz not null default now(),
  primary key (region, youtube_id)
);
alter table public.music_charts enable row level security;

-- 4. Songs shown on a listener's home page, so the next visit differs -------------
create table if not exists public.track_impressions (
  user_id       uuid not null references auth.users (id) on delete cascade,
  youtube_id    text not null,
  shown         integer not null default 1,
  last_shown_at timestamptz not null default now(),
  primary key (user_id, youtube_id)
);
alter table public.track_impressions enable row level security;

-- 5. When each background refresh last ran ----------------------------------------
create table if not exists public.catalog_refresh (
  key          text primary key,
  refreshed_at timestamptz not null default now()
);
alter table public.catalog_refresh enable row level security;

/** True for exactly one caller per interval, so visitors never refresh twice. */
create or replace function public.claim_refresh(p_key text, p_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.catalog_refresh as c (key, refreshed_at) values (p_key, now())
  on conflict (key) do update set refreshed_at = now()
    where c.refreshed_at < now() - make_interval(secs => p_seconds);
  get diagnostics n = row_count;
  return n > 0;
end $$;

create or replace function public.record_impressions(p_user uuid, p_ids text[])
returns void language sql security definer set search_path = '' as $$
  insert into public.track_impressions as i (user_id, youtube_id)
  select distinct p_user, x from unnest(p_ids) x
  on conflict (user_id, youtube_id) do update
    set shown = case when i.last_shown_at < now() - interval '14 days' then 1 else i.shown + 1 end,
        last_shown_at = now();
$$;

/** Replace one region's chart, remembering where each song was before. */
create or replace function public.save_chart(p_region text, p_ids text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(array_length(p_ids, 1), 0) = 0 then return; end if;
  create temp table _old on commit drop as
    select youtube_id, rank from public.music_charts where region = p_region;
  delete from public.music_charts where region = p_region;
  insert into public.music_charts (region, youtube_id, rank, prev_rank)
  select p_region, n.id, min(n.ord)::integer, min(o.rank)
  from unnest(p_ids) with ordinality n(id, ord)
  left join pg_temp._old o on o.youtube_id = n.id
  group by n.id;
  drop table pg_temp._old;
end $$;

/** Write YouTube facts onto songs we already have. Nulls keep the old value. */
create or replace function public.save_track_stats(p_rows jsonb)
returns void language sql security definer set search_path = '' as $$
  update public.tracks t set
    published_at     = coalesce(r.published_at, t.published_at),
    view_count       = coalesce(r.view_count, t.view_count),
    channel_id       = coalesce(r.channel_id, t.channel_id),
    duration_seconds = coalesce(r.duration_seconds, t.duration_seconds),
    tags             = coalesce(r.tags, t.tags),
    is_playable      = t.is_playable and coalesce(r.playable, true),
    stats_at         = now()
  from jsonb_to_recordset(p_rows) as r(
    youtube_id text, published_at timestamptz, view_count bigint, channel_id text,
    duration_seconds integer, tags text[], playable boolean)
  where t.youtube_id = r.youtube_id;
$$;

/** Songs people played that never reached the catalogue. */
create or replace function public.absorb_played_tracks()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.tracks (youtube_id, title, artist, genre, thumbnail_url, is_playable)
  select distinct on (p.youtube_id) p.youtube_id, p.title, p.artist, 'community', p.thumbnail_url, true
  from public.play_history p
  where not exists (select 1 from public.tracks t where t.youtube_id = p.youtube_id)
  order by p.youtube_id, p.played_at desc
  on conflict (youtube_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

/**
 * One row per listener and song. `good` is false when they moved on quickly:
 * measured where we have it, otherwise read from the gap to their next play.
 */
create or replace view public.listens with (security_invoker = true) as
select user_id, youtube_id, title, artist, played_at, listened_seconds, track_seconds, gap_seconds,
  case
    when listened_seconds is not null
      then listened_seconds >= least(30, coalesce(nullif(track_seconds, 0), 60) * 0.5)
    when gap_seconds is null then true
    else gap_seconds >= 30
  end as good
from (
  select user_id, youtube_id, title, artist, played_at, listened_seconds, track_seconds,
    extract(epoch from lead(played_at) over (partition by user_id order by played_at) - played_at) as gap_seconds
  from public.play_history
) p;
revoke all on public.listens from anon, authenticated;
grant select on public.listens to service_role;

/** What Tazama as a whole is playing. Each listener counts once per song. */
create or replace function public.music_popular(p_limit integer default 400)
returns table (youtube_id text, listeners bigint, heat double precision)
language sql stable security definer set search_path = '' as $$
  select u.youtube_id, count(*), sum(u.w)
  from (
    select l.youtube_id, l.user_id, max(exp(-extract(epoch from now() - l.played_at) / (86400.0 * 21))) as w
    from public.listens l
    where l.good and l.played_at > now() - interval '180 days'
    group by 1, 2
  ) u
  group by 1 order by 3 desc limit p_limit;
$$;

/** Songs enjoyed by people who enjoy the same songs as this listener. */
create or replace function public.music_neighbours(p_user uuid, p_limit integer default 300)
returns table (youtube_id text, score double precision)
language sql stable security definer set search_path = '' as $$
  with liked as (
    select l.user_id, l.youtube_id from public.listens l where l.good
    union
    select k.user_id, k.video_id from public.liked_tracks k
  ),
  sizes as (select user_id, count(*) n from liked group by 1),
  mine as (select youtube_id from liked where user_id = p_user),
  similar_people as (
    select o.user_id, count(*) / sqrt(s.n::double precision * greatest((select count(*) from mine), 1)) as sim
    from liked o join mine using (youtube_id) join sizes s on s.user_id = o.user_id
    where o.user_id <> p_user
    group by o.user_id, s.n having count(*) >= 2
    order by 2 desc limit 30
  )
  select l.youtube_id, sum(p.sim)
  from liked l join similar_people p using (user_id)
  where not exists (select 1 from mine m where m.youtube_id = l.youtube_id)
  group by 1 order by 2 desc limit p_limit;
$$;

revoke all on function public.claim_refresh(text, integer) from public, anon, authenticated;
revoke all on function public.record_impressions(uuid, text[]) from public, anon, authenticated;
revoke all on function public.save_chart(text, text[]) from public, anon, authenticated;
revoke all on function public.save_track_stats(jsonb) from public, anon, authenticated;
revoke all on function public.absorb_played_tracks() from public, anon, authenticated;
revoke all on function public.music_popular(integer) from public, anon, authenticated;
revoke all on function public.music_neighbours(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_refresh(text, integer) to service_role;
grant execute on function public.record_impressions(uuid, text[]) to service_role;
grant execute on function public.save_chart(text, text[]) to service_role;
grant execute on function public.save_track_stats(jsonb) to service_role;
grant execute on function public.absorb_played_tracks() to service_role;
grant execute on function public.music_popular(integer) to service_role;
grant execute on function public.music_neighbours(uuid, integer) to service_role;
