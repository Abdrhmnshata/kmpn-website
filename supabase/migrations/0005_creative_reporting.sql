-- Creative reporting: how each ad creative performs on Meta, one row per ad
-- per day, read from the Marketing API by the site itself (lib/creative/sync.ts).
-- Run once in the Supabase SQL editor. Running it again changes nothing.
--
-- Server only, like the HR tables: row level security is on with no policy,
-- so a signed-in account (a client's too) reads nothing directly. The pages
-- under /team/solutions check who is asking.

begin;

create table if not exists public.cr_accounts (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name            text not null check (name <> ''),
  -- The Meta ad account, digits only (no "act_").
  meta_id         text not null unique check (meta_id ~ '^\d{5,20}$'),
  currency        text not null default 'EGP',
  timezone        text not null default 'Africa/Cairo',
  -- ROAS to reach, and the least that is acceptable; the verdicts need both.
  target_roas     numeric check (target_roas > 0),
  floor_roas      numeric check (floor_roas > 0),
  active          boolean not null default true,
  -- History is loaded back to this day.
  first_day       date not null,
  -- The days held so far, both ends included; null before the first sync.
  loaded_from     date,
  synced_to       date,
  last_sync_at    timestamptz,
  last_error      text not null default '',
  -- Set while a sync runs, so two never run on one account at once.
  sync_started_at timestamptz,
  created_at      timestamptz not null default now(),
  check (floor_roas is null or target_roas is null or floor_roas <= target_roas)
);

create table if not exists public.cr_ads (
  ad_id         text primary key,
  account_id    uuid not null references public.cr_accounts (id) on delete cascade,
  name          text not null default '',
  campaign      text not null default '',
  adset         text not null default '',
  objective     text not null default '',
  -- Meta's effective_status; '' when Meta no longer hands the ad out.
  status        text not null default '',
  launched      date,
  -- Ads that show the same video, image or catalog share this ('' = not read yet).
  creative_key  text not null default '',
  format        text not null default 'image' check (format in ('video', 'image', 'catalog')),
  video_id      text,
  video_length  numeric,
  headline      text not null default '',
  body          text not null default '',
  preview_url   text,
  -- The cover's path in the creative-media bucket; null = not fetched yet, '' = Meta had none.
  thumb         text,
  updated_at    timestamptz not null default now()
);
create index if not exists cr_ads_account_idx on public.cr_ads (account_id, creative_key);

create table if not exists public.cr_days (
  ad_id       text not null references public.cr_ads (ad_id) on delete cascade,
  account_id  uuid not null references public.cr_accounts (id) on delete cascade,
  day         date not null,
  spend       numeric not null default 0,
  impressions numeric not null default 0,
  clicks      numeric not null default 0,
  purchases   numeric not null default 0,
  value       numeric not null default 0,
  atc         numeric not null default 0,
  checkout    numeric not null default 0,
  lpv         numeric not null default 0,
  v3s         numeric not null default 0,
  plays       numeric not null default 0,
  thruplay    numeric not null default 0,
  p25         numeric not null default 0,
  p50         numeric not null default 0,
  p75         numeric not null default 0,
  p95         numeric not null default 0,
  p100        numeric not null default 0,
  primary key (ad_id, day)
);
create index if not exists cr_days_account_idx on public.cr_days (account_id, day);

alter table public.cr_accounts enable row level security;
alter table public.cr_ads      enable row level security;
alter table public.cr_days     enable row level security;
revoke all on public.cr_accounts, public.cr_ads, public.cr_days from anon, authenticated;

-- ---------------------------------------------------------------- reads --
-- Both answer with one json value, so PostgREST's 1000-row limit never cuts
-- a long range short.

/* Each ad's numbers summed over a range. */
create or replace function public.cr_totals(p_account uuid, p_from date, p_to date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
  from (
    select ad_id,
      sum(spend) spend, sum(impressions) impressions, sum(clicks) clicks,
      sum(purchases) purchases, sum(value) value, sum(atc) atc, sum(checkout) checkout,
      sum(lpv) lpv, sum(v3s) v3s, sum(plays) plays, sum(thruplay) thruplay,
      sum(p25) p25, sum(p50) p50, sum(p75) p75, sum(p95) p95, sum(p100) p100
    from public.cr_days
    where account_id = p_account and day between p_from and p_to
    group by ad_id
  ) t;
$$;

/* Each day's numbers, over the whole account or only the ads given. */
create or replace function public.cr_daily(p_account uuid, p_from date, p_to date, p_ads text[] default null)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.day), '[]'::jsonb)
  from (
    select day,
      sum(spend) spend, sum(impressions) impressions, sum(clicks) clicks,
      sum(purchases) purchases, sum(value) value, sum(atc) atc, sum(checkout) checkout,
      sum(lpv) lpv, sum(v3s) v3s, sum(plays) plays, sum(thruplay) thruplay,
      sum(p25) p25, sum(p50) p50, sum(p75) p75, sum(p95) p95, sum(p100) p100
    from public.cr_days
    where account_id = p_account and day between p_from and p_to
      and (p_ads is null or ad_id = any (p_ads))
    group by day
  ) t;
$$;

revoke execute on function public.cr_totals(uuid, date, date) from public, anon, authenticated;
revoke execute on function public.cr_daily(uuid, date, date, text[]) from public, anon, authenticated;
grant execute on function public.cr_totals(uuid, date, date) to service_role;
grant execute on function public.cr_daily(uuid, date, date, text[]) to service_role;
grant select, insert, update, delete on public.cr_accounts, public.cr_ads, public.cr_days to service_role;

-- --------------------------------------------------------------- covers --
-- Meta's own image links stop working after a few days, so covers are kept
-- here. Private: pages hand out links that end after an hour.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('creative-media', 'creative-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

commit;
