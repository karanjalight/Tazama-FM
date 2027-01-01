-- Tazama: People as a social network. Handles and characters, follows, posts,
-- battles, comments, activity, reports, and richer chats.
-- Safe to re-run. Run AFTER social.sql, voice-notes.sql and explore.sql.
-- Everything is read and written by the service role, which checks who is
-- asking. The one exception: people may read their own activity (for realtime).

-- 1. Who someone is -----------------------------------------------------------------
alter table public.profiles
  add column if not exists handle text,
  add column if not exists bio text not null default '',
  add column if not exists look jsonb,
  add column if not exists anthem jsonb;

create or replace function public.make_handle(p_name text)
returns text language plpgsql volatile set search_path = '' as $$
declare base text; try text; n integer := 0;
begin
  base := left(btrim(regexp_replace(lower(p_name), '[^a-z0-9]+', '_', 'g'), '_'), 18);
  if length(base) < 3 then base := 'listener'; end if;
  try := base;
  while exists (select 1 from public.profiles where handle = try)
     or try in ('activity', 'post', 'studio', 'me', 'admin', 'tazama', 'support', 'search') loop
    n := n + 1;
    try := base || '_' || (case when n < 20 then floor(random() * 900 + 100) else floor(random() * 9000000 + 1000000) end)::text;
  end loop;
  return try;
end $$;

create or replace function public.give_handle()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.handle is null and coalesce(new.full_name, '') <> '' then
    new.handle := public.make_handle(new.full_name);
  end if;
  return new;
end $$;
drop trigger if exists give_handle on public.profiles;
create trigger give_handle before insert or update of full_name, handle on public.profiles
  for each row execute function public.give_handle();

do $$ declare r record; begin
  for r in select id, full_name from public.profiles where handle is null and full_name <> '' order by created_at loop
    update public.profiles set handle = public.make_handle(r.full_name) where id = r.id;
  end loop;
end $$;
create unique index if not exists profiles_handle_idx on public.profiles (handle);

alter table public.profiles drop constraint if exists profiles_handle_check, drop constraint if exists profiles_bio_check, drop constraint if exists profiles_look_check;
alter table public.profiles
  add constraint profiles_handle_check check (handle ~ '^[a-z0-9_]{3,30}$' and handle not in ('activity', 'post', 'studio', 'me', 'admin', 'tazama', 'support', 'search')),
  add constraint profiles_bio_check check (length(bio) <= 160),
  add constraint profiles_look_check check (pg_column_size(look) < 1000 and pg_column_size(anthem) < 2000);

-- What their listening says about them, worked out now and then by the app.
create table if not exists public.music_characters (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  data        jsonb not null,
  computed_at timestamptz not null default now()
);
alter table public.music_characters enable row level security;

-- 2. Follows --------------------------------------------------------------------------
create table if not exists public.user_follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists user_follows_followee_idx on public.user_follows (followee_id, created_at desc);
alter table public.user_follows enable row level security;

-- 3. Posts ----------------------------------------------------------------------------
create table if not exists public.posts (
  id         uuid primary key default gen_random_uuid(),
  -- Null for the battle Tazama sets each day.
  user_id    uuid references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('track', 'battle', 'character')),
  caption    text not null default '' check (length(caption) <= 500),
  tracks     jsonb not null default '[]' check (jsonb_typeof(tracks) = 'array' and jsonb_array_length(tracks) <= 2),
  card       jsonb,
  day        date unique,
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists posts_created_idx on public.posts (created_at desc) where not hidden;
create index if not exists posts_user_idx on public.posts (user_id, created_at desc);
alter table public.posts enable row level security;

create table if not exists public.post_likes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_likes enable row level security;

create table if not exists public.post_votes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  choice  smallint not null check (choice in (0, 1)),
  primary key (post_id, user_id)
);
alter table public.post_votes enable row level security;

create table if not exists public.post_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  body       text not null default '' check (length(body) <= 500),
  -- A comment can answer with a song.
  track      jsonb,
  hidden     boolean not null default false,
  created_at timestamptz not null default now(),
  check (body <> '' or track is not null)
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);
alter table public.post_comments enable row level security;

-- 4. Activity: who followed, liked, commented, voted ---------------------------------------
create table if not exists public.social_activity (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  actor_id   uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('follow', 'like', 'comment', 'vote')),
  post_id    uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.post_comments (id) on delete cascade,
  seen_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists social_activity_user_idx on public.social_activity (user_id, created_at desc);
-- Liking, unliking and liking again is still one thing to hear about.
create unique index if not exists social_activity_once_idx
  on public.social_activity (user_id, actor_id, kind, coalesce(post_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where kind <> 'comment';
alter table public.social_activity enable row level security;
drop policy if exists "social_activity_select_own" on public.social_activity;
create policy "social_activity_select_own" on public.social_activity for select using (auth.uid() = user_id);

-- 5. Reports. Three different people hide a post or comment until someone looks. ---------------
create table if not exists public.social_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  subject     text not null check (subject in ('post', 'comment', 'person')),
  subject_id  uuid not null,
  reason      text not null default '',
  created_at  timestamptz not null default now(),
  unique (reporter_id, subject, subject_id)
);
alter table public.social_reports enable row level security;

create or replace function public.report_social(p_reporter uuid, p_subject text, p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.social_reports (reporter_id, subject, subject_id, reason)
  values (p_reporter, p_subject, p_id, left(p_reason, 200)) on conflict do nothing;
  if (select count(*) from public.social_reports where subject = p_subject and subject_id = p_id) >= 3 then
    if p_subject = 'post' then update public.posts set hidden = true where id = p_id and user_id is not null; end if;
    if p_subject = 'comment' then update public.post_comments set hidden = true where id = p_id; end if;
  end if;
end $$;

-- 6. Chats: replies, reactions, rooms and posts as messages, unsending --------------------------
alter table public.messages
  add column if not exists reply_to uuid references public.messages (id) on delete set null,
  add column if not exists meta jsonb,
  add column if not exists deleted_at timestamptz;
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('text', 'track', 'voice', 'room', 'post'));

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  emoji      text not null check (length(emoji) <= 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.message_reactions enable row level security;

-- 7. Reading it all, each in one trip ---------------------------------------------------------------

/** People this viewer shouldn't see: blocked in either direction. */
create or replace function public.hidden_from(p_viewer uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select blocked_id from public.blocked_users where blocker_id = p_viewer
  union select blocker_id from public.blocked_users where blocked_id = p_viewer;
$$;

/** What the app needs to draw each of these people, for this viewer. */
create or replace function public.social_people(p_viewer uuid, p_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.full_name, 'handle', p.handle, 'bio', p.bio, 'look', p.look, 'anthem', p.anthem,
    'avatar', p.avatar_key, 'genres', p.genre_preferences, 'open', p.activity_public or p.id = p_viewer,
    'mind', c.data, 'mindAt', c.computed_at,
    'points', coalesce((select sum(points) from public.point_events where user_id = p.id), 0),
    'followers', (select count(*) from public.user_follows where followee_id = p.id),
    'following', (select count(*) from public.user_follows where follower_id = p.id),
    'posts', (select count(*) from public.posts where user_id = p.id and not hidden),
    'followed', exists (select 1 from public.user_follows where follower_id = p_viewer and followee_id = p.id),
    'followsYou', exists (select 1 from public.user_follows where follower_id = p.id and followee_id = p_viewer),
    'youBlocked', exists (select 1 from public.blocked_users where blocker_id = p_viewer and blocked_id = p.id),
    'blockedYou', exists (select 1 from public.blocked_users where blocker_id = p.id and blocked_id = p_viewer),
    'last', case when p.activity_public or p.id = p_viewer then (
      select jsonb_build_object('youtubeId', h.youtube_id, 'title', h.title, 'artist', h.artist, 'at', h.played_at)
      from public.play_history h where h.user_id = p.id and h.played_at > now() - interval '24 hours'
      order by h.played_at desc limit 1) end
  ) order by array_position(p_ids, p.id)), '[]')
  from public.profiles p left join public.music_characters c on c.user_id = p.id
  where p.id = any (p_ids);
$$;

/**
 * Which posts come next. 'all' puts newer first, lifted by likes, comments and
 * following the author; the others are plain newest first. Pass the last
 * place back as p_before for more.
 */
create or replace function public.social_feed(p_viewer uuid, p_scope text, p_user uuid, p_before timestamptz, p_limit integer)
returns table (id uuid, place timestamptz) language sql stable security definer set search_path = '' as $$
  select * from (
    select p.id, case when p_scope = 'all' then p.created_at
        + interval '5 hours' * ln(1 + (select count(*) from public.post_likes l where l.post_id = p.id)
                                    + 2 * (select count(*) from public.post_comments c where c.post_id = p.id))
        + case when exists (select 1 from public.user_follows f where f.follower_id = p_viewer and f.followee_id = p.user_id) then interval '18 hours' else interval '0' end
      else p.created_at end as place
    from public.posts p
    where not p.hidden and (p.user_id is null or p.user_id not in (select public.hidden_from(p_viewer)))
      and case p_scope
        when 'all' then p.created_at > now() - interval '90 days'
        when 'following' then p.user_id = p_viewer or p.user_id in (select followee_id from public.user_follows where follower_id = p_viewer)
        else p.user_id = p_user end
  ) q where p_before is null or q.place < p_before
  order by q.place desc limit least(p_limit, 50);
$$;

/** These posts, with everything around them. */
create or replace function public.social_posts(p_viewer uuid, p_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'userId', p.user_id, 'kind', p.kind, 'caption', p.caption, 'tracks', p.tracks, 'card', p.card,
    'day', p.day, 'at', p.created_at,
    'likes', (select count(*) from public.post_likes where post_id = p.id),
    'liked', exists (select 1 from public.post_likes where post_id = p.id and user_id = p_viewer),
    'likedBy', (select f.full_name from public.post_likes l join public.user_follows u on u.followee_id = l.user_id and u.follower_id = p_viewer
                join public.profiles f on f.id = l.user_id where l.post_id = p.id order by l.created_at desc limit 1),
    'comments', (select count(*) from public.post_comments where post_id = p.id and not hidden),
    'votes', (select jsonb_build_array(count(*) filter (where choice = 0), count(*) filter (where choice = 1)) from public.post_votes where post_id = p.id),
    'vote', (select choice from public.post_votes where post_id = p.id and user_id = p_viewer)
  ) order by array_position(p_ids, p.id)), '[]')
  from public.posts p
  where p.id = any (p_ids) and (not p.hidden or p.user_id = p_viewer)
    and (p.user_id is null or p.user_id not in (select public.hidden_from(p_viewer)));
$$;

/** Who has played something in the last day, people you follow first. */
create or replace function public.social_stories(p_viewer uuid, p_limit integer default 24)
returns jsonb language sql stable security definer set search_path = '' as $$
  with heard as (
    select h.user_id, h.youtube_id, max(h.title) title, max(h.artist) artist, max(h.played_at) at, count(*) n
    from public.play_history h join public.profiles p on p.id = h.user_id
    where h.played_at > now() - interval '24 hours'
      and (p.activity_public or p.id = p_viewer) and p.onboarding_complete
      and h.user_id not in (select public.hidden_from(p_viewer))
    group by 1, 2
  ), people as (
    select user_id, max(at) at,
      exists (select 1 from public.user_follows f where f.follower_id = p_viewer and f.followee_id = heard.user_id) followed
    from heard group by 1
    order by (user_id = p_viewer) desc, followed desc, at desc limit p_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', w.user_id, 'at', w.at, 'followed', w.followed, 'songs', (
      select jsonb_agg(jsonb_build_object('youtubeId', s.youtube_id, 'title', s.title, 'artist', s.artist, 'at', s.at, 'times', s.n) order by s.at desc)
      from (select * from heard where user_id = w.user_id order by at desc limit 6) s))
    order by (w.user_id = p_viewer) desc, w.followed desc, w.at desc), '[]')
  from people w;
$$;

/** Points earned since p_since, for everyone or just p_viewer's people. */
create or replace function public.social_ranking(p_viewer uuid, p_since timestamptz, p_friends boolean, p_limit integer default 50)
returns table (user_id uuid, points bigint) language sql stable security definer set search_path = '' as $$
  select e.user_id, sum(e.points) from public.point_events e join public.profiles p on p.id = e.user_id
  where e.created_at > p_since and p.onboarding_complete and p.full_name <> ''
    and e.user_id not in (select public.hidden_from(p_viewer))
    and (not p_friends or e.user_id = p_viewer or e.user_id in (select followee_id from public.user_follows where follower_id = p_viewer))
  group by 1 order by 2 desc, 1 limit least(p_limit, 100);
$$;

/** Someone's conversations, latest first: who's in them, last message, unread count. */
create or replace function public.chat_list(p_user uuid, p_only uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'kind', c.kind, 'name', c.name,
      'people', (select jsonb_agg(jsonb_build_object('id', o.user_id, 'readAt', o.last_read_at)) from public.conversation_participants o where o.conversation_id = c.id and o.user_id <> p_user),
      'last', to_jsonb(m), 'unread', (select count(*) from public.messages x where x.conversation_id = c.id and x.created_at > me.last_read_at and x.sender_id <> p_user and x.deleted_at is null))
    order by coalesce(m.created_at, c.created_at) desc), '[]')
  from public.conversation_participants me
  join public.conversations c on c.id = me.conversation_id
  left join lateral (select * from public.messages x where x.conversation_id = c.id order by x.created_at desc limit 1) m on true
  where me.user_id = p_user and (p_only is null or c.id = p_only)
    -- A chat someone opened but never wrote in is only there for them.
    and (m.id is not null or c.created_by = p_user or c.kind = 'group');
$$;

/** The one-to-one chat between two people, made if there isn't one. */
create or replace function public.open_dm(p_from uuid, p_to uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare found uuid;
begin
  if p_from = p_to or p_to in (select public.hidden_from(p_from)) then return null; end if;
  -- Two taps at once must not make two chats.
  perform pg_advisory_xact_lock(hashtextextended(least(p_from, p_to)::text || greatest(p_from, p_to)::text, 0));
  select c.id into found from public.conversations c
    join public.conversation_participants a on a.conversation_id = c.id and a.user_id = p_from
    join public.conversation_participants b on b.conversation_id = c.id and b.user_id = p_to
    where c.kind = 'dm' order by c.created_at limit 1;
  if found is null then
    insert into public.conversations (kind, created_by) values ('dm', p_from) returning id into found;
    insert into public.conversation_participants (conversation_id, user_id) values (found, p_from), (found, p_to);
  end if;
  return found;
end $$;

-- 8. Only the app itself may use any of this --------------------------------------------------------
do $$ declare f text; begin
  foreach f in array array['make_handle(text)', 'give_handle()', 'report_social(uuid, text, uuid, text)', 'hidden_from(uuid)', 'social_people(uuid, uuid[])',
    'social_feed(uuid, text, uuid, timestamptz, integer)', 'social_posts(uuid, uuid[])', 'social_stories(uuid, integer)',
    'social_ranking(uuid, timestamptz, boolean, integer)', 'chat_list(uuid, uuid)', 'open_dm(uuid, uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- 9. Activity arrives live ------------------------------------------------------------------------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'social_activity') then
    alter publication supabase_realtime add table public.social_activity;
  end if;
end $$;
