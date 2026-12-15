-- سجل النشاط: who opened the client portal, when, on what device and from
-- which city. Read by /admin/activity and /team/activity.
-- Run once in the Supabase SQL editor. Running it again changes nothing.
--
-- One row is one visit: pages opened within 30 minutes of each other, by the
-- same account on the same device. No IP address is kept, only the city and
-- the country it maps to. Deleting an account deletes its visits.

create table if not exists public.portal_visits (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  -- 'visit': recorded by the portal. 'login': an entry from before this log,
  -- copied below from Supabase's accounts, with no device or place.
  source       text not null default 'visit' check (source in ('visit', 'login')),
  started_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  pages        text[] not null default '{}',
  device_type  text,
  device       text,
  os           text,
  browser      text,
  country      text,
  city         text
);

create index if not exists portal_visits_user_idx
  on public.portal_visits (user_id, last_seen_at desc);

-- Server only: no policy is written, so a signed-in client reads nothing.
alter table public.portal_visits enable row level security;
revoke all on public.portal_visits from anon, authenticated;
grant select, insert, update on public.portal_visits to service_role;

-- -------------------------------------------------------------- recording --

-- Continues the visit in progress, or starts a new one.
create or replace function public.log_portal_visit(
  p_user        uuid,
  p_page        text,
  p_device_type text default null,
  p_device      text default null,
  p_os          text default null,
  p_browser     text default null,
  p_country     text default null,
  p_city        text default null
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Two tabs opened together are one visit, not two.
  perform pg_advisory_xact_lock(hashtextextended('portal_visits:' || p_user::text, 0));

  update public.portal_visits v
     set last_seen_at = now(),
         pages   = case when p_page = any (v.pages) then v.pages else array_append(v.pages, p_page) end,
         country = coalesce(p_country, v.country),
         city    = coalesce(p_city, v.city)
   where v.id = (
     select c.id
       from public.portal_visits c
      where c.user_id = p_user
        and c.source = 'visit'
        and c.device  is not distinct from p_device
        and c.os      is not distinct from p_os
        and c.browser is not distinct from p_browser
        and c.last_seen_at > now() - interval '30 minutes'
      order by c.last_seen_at desc
      limit 1
   );

  if not found then
    insert into public.portal_visits
      (user_id, pages, device_type, device, os, browser, country, city)
    values
      (p_user, array[p_page], p_device_type, p_device, p_os, p_browser, p_country, p_city);
  end if;
end;
$$;

-- Functions are open to everyone by default; this one is the server's.
revoke all on function public.log_portal_visit(uuid, text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.log_portal_visit(uuid, text, text, text, text, text, text, text)
  to service_role;

-- ---------------------------------------------------------------- summary --

-- One row per account: first and last time, how many visits, and the device
-- and place of the latest one.
create or replace view public.portal_visit_summary
with (security_invoker = true) as
select s.user_id, s.first_at, s.last_at, s.visits,
       l.device_type, l.device, l.os, l.browser, l.country, l.city
  from (
    select user_id,
           min(started_at)   as first_at,
           max(last_seen_at) as last_at,
           count(*)::int     as visits
      from public.portal_visits
     group by user_id
  ) s
  left join lateral (
    select v.device_type, v.device, v.os, v.browser, v.country, v.city
      from public.portal_visits v
     where v.user_id = s.user_id and v.source = 'visit'
     order by v.last_seen_at desc
     limit 1
  ) l on true;

revoke all on public.portal_visit_summary from anon, authenticated;
grant select on public.portal_visit_summary to service_role;

-- --------------------------------------------------------------- history --

-- Entries from before this log, so «أول مرة» is not the day it was switched
-- on. Supabase keeps four moments a client was surely in: when they confirmed
-- their email (the link signs them in), each sign-in still open and the last
-- time it was used, and the latest sign-in. Moments within five minutes of
-- each other are one entry.
do $$
begin
  if not exists (select 1 from public.portal_visits where source = 'login') then
    insert into public.portal_visits (user_id, source, started_at, last_seen_at)
    select user_id, 'login', at, at
      from (
        select user_id, at, lag(at) over (partition by user_id order by at) as before
          from (
            select id as user_id, email_confirmed_at as at from auth.users
             where last_sign_in_at is not null
            union all
            select id, last_sign_in_at from auth.users
            union all
            select user_id, created_at from auth.sessions
            union all
            select user_id, refreshed_at at time zone 'utc' from auth.sessions
          ) moments
         where at is not null
      ) entries
     where before is null or at - before > interval '5 minutes';
  end if;
exception when others then
  raise notice 'Older entries were not copied: %', sqlerrm;
end;
$$;
