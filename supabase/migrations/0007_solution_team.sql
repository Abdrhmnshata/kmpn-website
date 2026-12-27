-- Which of the portal's solutions each person on KMPN's team sees. Run once in
-- the Supabase SQL editor, after 0006. Running it again changes nothing.
-- Server only: row level security on, no policy.

begin;

-- One row = this person sees this solution. The director sees them all and has
-- no rows. An account that is deleted takes its rows with it.
create table if not exists public.solution_team (
  solution_id text not null check (solution_id ~ '^[0-9a-f]{32}$'),
  member_id   uuid not null references auth.users (id) on delete cascade,
  given_by    text not null default '',
  created_at  timestamptz not null default now(),
  primary key (solution_id, member_id)
);

alter table public.solution_team enable row level security;
revoke all on public.solution_team from anon, authenticated;
grant select, insert, update, delete on public.solution_team to service_role;

commit;
