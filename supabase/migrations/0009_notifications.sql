-- What each client account has already seen in the portal's bell, and when a
-- client was last told on Slack that their ad account is running out of money. Run
-- once in the Supabase SQL editor, after 0008. Until then the bell works
-- without its count and nobody is told about a low balance. Running it again
-- changes nothing. Server only: row level security on, no policy.

begin;

create table if not exists public.portal_seen (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Which notice: "fawry:12", "resource:<Notion id>"… (lib/portal/notices.ts).
  notice  text not null check (length(notice) between 3 and 200),
  seen_at timestamptz not null default now(),
  primary key (user_id, notice)
);

alter table public.portal_seen enable row level security;
revoke all on public.portal_seen from anon, authenticated;
grant select, insert, update, delete on public.portal_seen to service_role;

-- Empty while the balance is fine.
alter table public.fw_accounts add column if not exists low_told_at timestamptz;

commit;
