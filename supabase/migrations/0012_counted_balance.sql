-- The balance KMPN's team reads on Meta and writes on the account's page of
-- Fawry codes, for the portal to count from while a card is the account's main
-- payment method: Meta does not tell the balance then. With it, when it was
-- written, and what that day had spent by then. Run once in the Supabase SQL
-- editor, after 0010. The site works before it is run, without that count.
-- Running it again changes nothing.

begin;

alter table public.fw_accounts
  add column if not exists counted_balance numeric check (counted_balance >= 0),
  add column if not exists counted_at timestamptz,
  add column if not exists counted_spent numeric;

-- The log also keeps who wrote it.
alter table public.fw_log drop constraint if exists fw_log_what_check;
alter table public.fw_log add constraint fw_log_what_check
  check (what in ('paid', 'pending', 'expired', 'added', 'deleted', 'plan', 'base', 'safe', 'balance'));

commit;
