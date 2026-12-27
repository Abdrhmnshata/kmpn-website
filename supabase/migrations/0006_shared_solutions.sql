-- Which of KMPN's solutions a client may open in their own portal, and the
-- Fawry codes dashboard. Run once in the Supabase SQL editor, after 0005.
-- Running it again changes nothing. Server only, like 0005: row level
-- security on, no policy; the pages check who is asking.

begin;

-- One row = this client may open this solution. Only the director writes here
-- (app/team/solutions/actions.ts). Ids are Notion pages, 32 hex digits:
-- the row in "KMPN Tech Solutions", and the client's row in KC.
create table if not exists public.solution_shares (
  solution_id text not null check (solution_id ~ '^[0-9a-f]{32}$'),
  customer_id text not null check (customer_id ~ '^[0-9a-f]{32}$'),
  shared_by   text not null default '',
  created_at  timestamptz not null default now(),
  primary key (solution_id, customer_id)
);

-- The client an ad account belongs to: a shared report shows them only theirs.
alter table public.cr_accounts
  add column if not exists customer_id text check (customer_id ~ '^[0-9a-f]{32}$');

-- An ad account topped up with Fawry codes. Its codes and planned spend stay
-- in the team's Google Sheet; these rows only say where they are.
create table if not exists public.fw_accounts (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name        text not null check (name <> ''),
  meta_id     text not null unique check (meta_id ~ '^\d{5,20}$'),
  sheet_id    text not null check (sheet_id ~ '^[A-Za-z0-9_-]{20,}$'),
  sheet_tab   text not null check (sheet_tab <> ''),
  customer_id text check (customer_id ~ '^[0-9a-f]{32}$'),
  -- Both totals at one moment, to tell a code that is paid but not on Meta yet.
  base_funded numeric,
  base_paid   numeric,
  base_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- Who changed the sheet from the portal: in the sheet itself every such change
-- carries the site's own account.
create table if not exists public.fw_log (
  id         bigint generated always as identity primary key,
  account_id uuid not null references public.fw_accounts (id) on delete cascade,
  who        text not null,
  what       text not null check (what in ('paid', 'pending', 'plan', 'base')),
  day        date,
  code       text not null default '',
  value      text not null default '',
  at         timestamptz not null default now()
);
create index if not exists fw_log_account_idx on public.fw_log (account_id, at desc);

alter table public.solution_shares enable row level security;
alter table public.fw_accounts     enable row level security;
alter table public.fw_log          enable row level security;
revoke all on public.solution_shares, public.fw_accounts, public.fw_log from anon, authenticated;
grant select, insert, update, delete on public.solution_shares, public.fw_accounts, public.fw_log to service_role;

commit;
