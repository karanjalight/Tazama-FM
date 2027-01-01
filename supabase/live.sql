-- Tazama — Live rooms for listeners. Run after rooms.sql and people.sql. Safe to run again.
--
-- A room keeps its own time: room_playback says which song is on and when it started, and
-- everyone works out the rest from the clock. Nobody has to stay connected for the music to go on.
-- room_queue.added_by and room_track_likes.user_id are text in some databases and uuid in others,
-- so they're compared as text and filled with a plain uuid, which suits both.
-- Only rooms without a business behind them use any of this; branch rooms work as before.

-- 1. Who is here now, what was on before, and votes to skip ------------------------------------------
alter table public.room_members add column if not exists last_seen timestamptz;
create index if not exists room_members_here_idx on public.room_members (room_id, last_seen desc) where last_seen is not null;

alter table public.room_playback
  add column if not exists version     integer not null default 0,
  add column if not exists duration_ms integer,
  add column if not exists picked_by   uuid,
  add column if not exists skips       uuid[] not null default '{}',
  add column if not exists recent      jsonb  not null default '[]';

-- 2. What people say, and what happens in the room -------------------------------------------------------
create table if not exists public.room_messages (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms (id) on delete cascade,
  -- Null when the room itself speaks ("now playing").
  user_id    uuid references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('text', 'request', 'join', 'playing')),
  body       text not null default '' check (length(body) <= 500),
  track      jsonb check (pg_column_size(track) < 2000),
  queue_id   uuid references public.room_queue (id) on delete set null,
  hidden     boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists room_messages_room_idx on public.room_messages (room_id, created_at desc);
create index if not exists room_messages_user_idx on public.room_messages (user_id, created_at desc);
create index if not exists room_messages_queue_idx on public.room_messages (queue_id);
-- No policies: messages are only read and written through the functions below.
alter table public.room_messages enable row level security;

-- The app writes to rooms through the server. Letting people write here directly would let someone
-- who was removed from a room put themselves back in.
drop policy if exists "members_insert_self" on public.room_members;
drop policy if exists "members_delete" on public.room_members;
drop policy if exists "queue_insert_member" on public.room_queue;
drop policy if exists "queue_update_host" on public.room_queue;
drop policy if exists "queue_delete" on public.room_queue;
drop policy if exists "playback_insert_host" on public.room_playback;
drop policy if exists "playback_update_host" on public.room_playback;
drop policy if exists "likes_insert_self" on public.room_track_likes;
drop policy if exists "likes_delete_self" on public.room_track_likes;

-- 3. Reports cover live messages too ------------------------------------------------------------------------
alter table public.social_reports drop constraint if exists social_reports_subject_check;
alter table public.social_reports add constraint social_reports_subject_check check (subject in ('post', 'comment', 'person', 'live'));
create or replace function public.report_social(p_reporter uuid, p_subject text, p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.social_reports (reporter_id, subject, subject_id, reason)
  values (p_reporter, p_subject, p_id, left(p_reason, 200)) on conflict do nothing;
  if (select count(*) from public.social_reports where subject = p_subject and subject_id = p_id) >= 3 then
    if p_subject = 'post' then update public.posts set hidden = true where id = p_id and user_id is not null; end if;
    if p_subject = 'comment' then update public.post_comments set hidden = true where id = p_id; end if;
    if p_subject = 'live' then update public.room_messages set hidden = true where id = p_id; end if;
  end if;
end $$;

-- 4. Reading a room ---------------------------------------------------------------------------------------------
/** Long enough that a phone in a tunnel, or with its screen off, isn't thrown out. */
create or replace function public.live_here(p_rooms uuid[])
returns table (room_id uuid, user_id uuid) language sql stable security definer set search_path = '' as $$
  select m.room_id, m.user_id from public.room_members m
  where m.room_id = any (p_rooms) and m.role <> 'removed' and m.last_seen > now() - interval '75 seconds'
  order by m.last_seen desc;
$$;

/**
 * Everything about a room for one person, and, when p_enter is true, a sign that they're in it.
 * Null when there's no such room for them. p_caps says how many people each plan lets in.
 */
create or replace function public.live_room(p_slug text, p_user uuid, p_enter boolean, p_caps jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.rooms; m public.room_members; host boolean; inside boolean; cap integer; plan text; status text; n integer;
begin
  select * into r from public.rooms where slug = p_slug and owner_business_id is null;
  if not found then return null; end if;
  select * into m from public.room_members where room_id = r.id and user_id = p_user;
  host := r.host_id = p_user;
  if r.access = 'private' and not host and m.user_id is null then return null; end if;
  if exists (select 1 from public.hidden_from(p_user) h where h = r.host_id) then return null; end if;

  select s.plan::text into plan from public.subscriptions s where s.account_id = r.host_id and s.status = 'active';
  plan := coalesce(plan, 'free');
  cap := (p_caps ->> plan)::integer;
  inside := coalesce(m.last_seen > now() - interval '75 seconds', false);
  status := case when coalesce(m.role, '') = 'removed' and not host then 'removed' when not r.is_live then 'ended' else 'in' end;

  if status = 'in' and not inside then
    -- One at a time, so two people can't take the last place.
    perform pg_advisory_xact_lock(hashtextextended(r.id::text, 0));
    select count(*) into n from public.live_here(array[r.id]) h where h.user_id <> p_user;
    if not host and n >= cap then status := 'full'; end if;
  end if;
  if status = 'in' and p_enter then
    insert into public.room_members (room_id, user_id, role, last_seen)
    values (r.id, p_user, case when host then 'host' else 'listener' end, now())
    on conflict (room_id, user_id) do update set last_seen = now();
    if m.last_seen is null or m.last_seen < now() - interval '20 minutes' then
      insert into public.room_messages (room_id, user_id, kind)
      select r.id, p_user, 'join' where exists (select 1 from auth.users where id = p_user)
        and not exists (select 1 from public.room_messages x where x.room_id = r.id and x.user_id = p_user and x.kind = 'join' and x.created_at > now() - interval '20 minutes');
    end if;
  end if;

  return jsonb_build_object(
    'room', jsonb_build_object('id', r.id, 'slug', r.slug, 'name', r.name, 'about', r.about, 'access', r.access, 'genres', r.genres, 'hostId', r.host_id),
    'status', status, 'plan', plan, 'cap', cap,
    'now', (extract(epoch from clock_timestamp()) * 1000)::bigint,
    'here', (select coalesce(jsonb_agg(h.user_id), '[]') from public.live_here(array[r.id]) h where h.user_id not in (select public.hidden_from(p_user))),
    'playback', (select jsonb_build_object('track', p.track, 'positionMs', p.position_ms, 'isPlaying', p.is_playing,
        'at', (extract(epoch from p.updated_at) * 1000)::bigint, 'version', p.version, 'durationMs', p.duration_ms, 'by', p.picked_by,
        'heardMs', p.listening_ms_total, 'skips', coalesce((select jsonb_agg(s) from unnest(p.skips) s), '[]'), 'recent', p.recent)
      from public.room_playback p where p.room_id = r.id),
    'queue', case when status <> 'in' then '[]'::jsonb else (select coalesce(jsonb_agg(q.item order by q.votes desc, q.created_at), '[]') from (
        select i.created_at, v.votes, jsonb_build_object('id', i.id, 'track', i.track, 'by', i.added_by, 'votes', v.votes, 'mine', v.mine) item
        from public.room_queue i, lateral (select count(*) votes, coalesce(bool_or(l.user_id::text = p_user::text), false) mine from public.room_track_likes l where l.queue_id = i.id) v
        where i.room_id = r.id and not i.played) q) end,
    'messages', case when status <> 'in' then '[]'::jsonb else (select coalesce(jsonb_agg(x.item order by x.created_at), '[]') from (
        select c.created_at, jsonb_build_object('id', c.id, 'by', c.user_id, 'kind', c.kind, 'body', c.body, 'track', c.track, 'queueId', c.queue_id,
          'at', (extract(epoch from c.created_at) * 1000)::bigint) item
        from public.room_messages c where c.room_id = r.id and not c.hidden and c.created_at > now() - interval '24 hours'
          and (c.user_id is null or c.user_id not in (select public.hidden_from(p_user)))
        order by c.created_at desc limit 80) x) end
  );
end $$;

-- 5. Doing things in a room ------------------------------------------------------------------------------------------
/**
 * One thing by one person who is in the room. p_id names what it's about, or, for something
 * new, the id it gets, so sending the same thing twice after a lost connection does it once.
 */
create or replace function public.live_do(p_slug text, p_user uuid, p_do text, p_id uuid default null, p_text text default '', p_track jsonb default null, p_version integer default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.rooms; host boolean; n integer; votes uuid[]; same uuid;
begin
  select * into r from public.rooms where slug = p_slug and owner_business_id is null;
  if not found then return 'gone'; end if;
  host := r.host_id = p_user;
  if host and p_do in ('open', 'end') then
    update public.rooms set is_live = p_do = 'open' where id = r.id;
    if p_do = 'open' then update public.room_playback set version = version + 1, updated_at = now() where room_id = r.id; end if;
    return 'ok';
  end if;
  if p_do = 'leave' then
    update public.room_members set last_seen = null where room_id = r.id and user_id = p_user;
    return 'ok';
  end if;
  -- Generous, so a message written in a tunnel still goes through afterwards.
  if not r.is_live or not exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = p_user and m.role <> 'removed' and m.last_seen > now() - interval '10 minutes')
     or exists (select 1 from public.hidden_from(p_user) h where h = r.host_id) then return 'gone'; end if;

  if p_do = 'say' then
    if exists (select 1 from public.room_messages where id = p_id) then return 'ok'; end if;
    if btrim(p_text) = '' then return 'no'; end if;
    if (select count(*) from public.room_messages where user_id = p_user and kind = 'text' and created_at > now() - interval '20 seconds') >= 10 then return 'slow'; end if;
    insert into public.room_messages (id, room_id, user_id, kind, body) values (p_id, r.id, p_user, 'text', left(btrim(p_text), 500)) on conflict do nothing;

  elsif p_do = 'request' then
    if exists (select 1 from public.room_queue where id = p_id) then return 'ok'; end if;
    perform pg_advisory_xact_lock(hashtextextended(r.id::text, 1));
    -- Asking for a song that's already lined up is a vote for it.
    select id into same from public.room_queue where room_id = r.id and not played and track ->> 'youtubeId' = p_track ->> 'youtubeId' limit 1;
    if same is not null then
      insert into public.room_track_likes (queue_id, user_id, room_id) values (same, p_user, r.id) on conflict do nothing;
      return 'already';
    end if;
    if (select count(*) from public.room_queue where room_id = r.id and not played) >= 100
       or (select count(*) from public.room_queue where room_id = r.id and not played and added_by::text = p_user::text) >= 10 then return 'many'; end if;
    insert into public.room_queue (id, room_id, track, added_by) values (p_id, r.id, p_track, p_user);
    insert into public.room_track_likes (queue_id, user_id, room_id) values (p_id, p_user, r.id);
    insert into public.room_messages (room_id, user_id, kind, track, queue_id) values (r.id, p_user, 'request', p_track, p_id);

  elsif p_do = 'vote' then
    insert into public.room_track_likes (queue_id, user_id, room_id)
    select id, p_user, r.id from public.room_queue where id = p_id and room_id = r.id and not played on conflict do nothing;
  elsif p_do = 'unvote' then
    delete from public.room_track_likes where queue_id = p_id and room_id = r.id and user_id::text = p_user::text;

  elsif p_do = 'unqueue' then
    delete from public.room_messages where queue_id in (select id from public.room_queue where id = p_id and room_id = r.id and not played and (host or added_by::text = p_user::text)) and kind = 'request';
    delete from public.room_queue where id = p_id and room_id = r.id and not played and (host or added_by::text = p_user::text);
  elsif p_do = 'unsay' then
    delete from public.room_messages where id = p_id and room_id = r.id and kind = 'text' and (host or user_id = p_user);
  elsif p_do = 'kick' then
    if not host or p_id = p_user then return 'no'; end if;
    update public.room_members set role = 'removed', last_seen = null where room_id = r.id and user_id = p_id;
    delete from public.room_queue where room_id = r.id and not played and added_by::text = p_id::text;
    delete from public.room_messages where room_id = r.id and user_id = p_id;

  elsif p_do = 'skip' then
    -- The host just skips. For everyone else it takes more than half of the people here.
    update public.room_playback set skips = case when p_user = any (skips) then skips else skips || p_user end
    where room_id = r.id and version = p_version returning skips into votes;
    if not found then return 'ok'; end if;
    select count(*) into n from public.live_here(array[r.id]);
    if host or (select count(*) from public.live_here(array[r.id]) h where h.user_id = any (votes)) > n / 2 then return 'turn'; end if;

  elsif p_do in ('pause', 'resume') then
    -- The host's call, or anyone's to start it again while the host is away.
    if not host and (p_do = 'pause' or exists (select 1 from public.live_here(array[r.id]) h where h.user_id = r.host_id)) then return 'no'; end if;
    update public.room_playback set version = version + 1, updated_at = now(), is_playing = p_do = 'resume',
      position_ms = case when is_playing then position_ms + least(extract(epoch from now() - updated_at) * 1000, 14400000)::integer else position_ms end
    where room_id = r.id and is_playing = (p_do = 'pause');
  else return 'no';
  end if;
  return 'ok';
end $$;

/** Put the next song on, if the one everyone was looking at is still on. Whoever asks first wins. */
create or replace function public.live_turn(p_room uuid, p_version integer, p_track jsonb, p_duration integer, p_by uuid, p_queue uuid, p_cap_ms bigint)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare p public.room_playback; heard bigint;
begin
  select * into p from public.room_playback where room_id = p_room for update;
  if not found or p.version <> p_version then return false; end if;
  heard := p.listening_ms_total + case when p.track is null or not p.is_playing then 0
    else greatest(0, least(extract(epoch from now() - p.updated_at) * 1000, coalesce(p.duration_ms, 300000) - p.position_ms))::bigint end;
  update public.room_playback set track = p_track, duration_ms = p_duration, picked_by = p_by, position_ms = 0, updated_at = now(),
    version = version + 1, skips = '{}', listening_ms_total = heard,
    is_playing = p_track is not null and (p_cap_ms is null or heard < p_cap_ms),
    recent = case when p.track is null then p.recent else (
      select jsonb_agg(x.t order by x.n) from jsonb_array_elements(jsonb_build_array(p.track || jsonb_build_object('by', p.picked_by)) || p.recent) with ordinality x(t, n) where x.n <= 30) end
  where room_id = p_room;
  if p_queue is not null then update public.room_queue set played = true where id = p_queue and room_id = p_room; end if;
  if p_track is not null then
    insert into public.room_messages (room_id, user_id, kind, track, queue_id) values (p_room, null, 'playing', p_track, p_queue);
  end if;
  return true;
end $$;

/** The first person to hear a song tells the room how long it is. */
create or replace function public.live_length(p_room uuid, p_version integer, p_duration integer)
returns void language sql volatile security definer set search_path = '' as $$
  update public.room_playback set duration_ms = p_duration
  where room_id = p_room and version = p_version and duration_ms is null and p_duration between 30000 and 14400000;
$$;

-- 6. Only the server may call these ------------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['report_social(uuid, text, uuid, text)', 'live_here(uuid[])', 'live_room(text, uuid, boolean, jsonb)',
    'live_do(text, uuid, text, uuid, text, jsonb, integer)', 'live_turn(uuid, integer, jsonb, integer, uuid, uuid, bigint)', 'live_length(uuid, integer, integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
