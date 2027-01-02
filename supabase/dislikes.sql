-- Songs someone never wants to hear. The other half of liked_tracks, with the
-- same shape and rules: a song is liked, disliked or neither, never both.
--
-- Run in the Supabase SQL editor (or psql) once. Safe to re-run (idempotent).

create table if not exists public.disliked_tracks (
  user_id       uuid not null references auth.users (id) on delete cascade,
  video_id      text not null,
  title         text not null,
  artist        text,
  created_at    timestamptz not null default now(),
  primary key (user_id, video_id)
);

alter table public.disliked_tracks enable row level security;

drop policy if exists "disliked_tracks_select_own" on public.disliked_tracks;
create policy "disliked_tracks_select_own" on public.disliked_tracks
  for select using (auth.uid() = user_id);
drop policy if exists "disliked_tracks_insert_own" on public.disliked_tracks;
create policy "disliked_tracks_insert_own" on public.disliked_tracks
  for insert with check (auth.uid() = user_id);
drop policy if exists "disliked_tracks_delete_own" on public.disliked_tracks;
create policy "disliked_tracks_delete_own" on public.disliked_tracks
  for delete using (auth.uid() = user_id);
