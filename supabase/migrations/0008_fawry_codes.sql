-- The Fawry codes themselves, kept in the portal instead of a Google Sheet:
-- KMPN's team adds a code, the client sees it, pays it and marks it paid. Run
-- once in the Supabase SQL editor, after 0007, before the site that needs it is
-- deployed. Running it again changes nothing.
-- Server only: row level security on, no policy.

begin;

create table if not exists public.fw_codes (
  id         bigint generated always as identity primary key,
  account_id uuid not null references public.fw_accounts (id) on delete cascade,
  -- Empty only for old codes that came from the sheet without a number.
  code       text not null default '' check (code ~ '^([A-Za-z0-9]{4,30})?$'),
  amount     numeric not null check (amount > 0),
  -- The day it is to be paid by.
  day        date not null,
  platform   text not null default 'Meta',
  status     text not null default 'Pending' check (status in ('Pending', 'Paid', 'Expired')),
  added_by   text not null default '',
  created_at timestamptz not null default now(),
  -- Who marked it paid, and when; empty for codes that came from the sheet.
  paid_by    text not null default '',
  paid_name  text not null default '',
  paid_at    timestamptz
);
create unique index if not exists fw_codes_code_idx on public.fw_codes (account_id, code) where code <> '';
create index if not exists fw_codes_day_idx on public.fw_codes (account_id, day desc);

-- An account no longer needs a sheet.
alter table public.fw_accounts alter column sheet_id drop not null;
alter table public.fw_accounts alter column sheet_tab drop not null;

-- The log also keeps codes added, deleted and marked expired.
alter table public.fw_log drop constraint if exists fw_log_what_check;
alter table public.fw_log add constraint fw_log_what_check
  check (what in ('paid', 'pending', 'expired', 'added', 'deleted', 'plan', 'base'));

alter table public.fw_codes enable row level security;
revoke all on public.fw_codes from anon, authenticated;
grant select, insert, update, delete on public.fw_codes to service_role;

commit;
