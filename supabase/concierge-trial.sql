-- Everyone gets a few concierge prompts before it asks for a subscription.
--
-- The count sits beside the subscription, where people can read their own row
-- but never write it, so deleting chats doesn't bring free prompts back.
--
-- Run in the Supabase SQL editor (or psql) once. Safe to re-run (idempotent).

alter table public.premium_access add column if not exists free_used int not null default 0;

-- Takes one free prompt and says how many are left after it, or null when there
-- were none to take. One statement, so two sent at once can't share the last one.
create or replace function public.concierge_spend(p_user uuid, p_limit int)
returns int language sql security definer set search_path = public as $$
  insert into premium_access as a (user_id, free_used)
  select p_user, 1 where p_limit > 0
  on conflict (user_id) do update set free_used = a.free_used + 1
    where a.free_used < p_limit
  returning p_limit - free_used;
$$;

-- Gives it back when there was no answer.
create or replace function public.concierge_refund(p_user uuid)
returns void language sql security definer set search_path = public as $$
  update premium_access set free_used = greatest(0, free_used - 1) where user_id = p_user;
$$;

revoke execute on function public.concierge_spend(uuid, int), public.concierge_refund(uuid) from public, anon, authenticated;
grant execute on function public.concierge_spend(uuid, int), public.concierge_refund(uuid) to service_role;
