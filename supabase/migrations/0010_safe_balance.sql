-- The balance KMPN's team counts as safe for an ad account, set on the
-- account's page of Fawry codes: under it the client's balance turns red and
-- they are warned on Slack. Run once in the Supabase SQL editor, after 0009,
-- before the site that needs it is deployed: until then there is no limit, so
-- no warning. The accounts already there start at 20,000, the limit until now;
-- a new one starts with none. Running it again changes nothing.

begin;

alter table public.fw_accounts
  add column if not exists safe_balance numeric default 20000 check (safe_balance > 0);
alter table public.fw_accounts alter column safe_balance drop default;

-- The log also keeps who changed it.
alter table public.fw_log drop constraint if exists fw_log_what_check;
alter table public.fw_log add constraint fw_log_what_check
  check (what in ('paid', 'pending', 'expired', 'added', 'deleted', 'plan', 'base', 'safe'));

commit;
