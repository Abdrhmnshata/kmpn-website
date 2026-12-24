-- الموارد البشرية: the team, leaves, payroll and who changed what. Replaces
-- the Notion databases under "KMPN HR"; the director copies them over once
-- from /admin/hr after running this.
-- Run once in the Supabase SQL editor. Running it again changes nothing.
--
-- Server only. Every table has row level security on and no policy, so a
-- signed-in account (a client's too) reads and writes nothing directly. The
-- site's server checks who is asking, and the functions below check again:
-- a manager can only answer the requests of their own direct reports.
-- Errors the site explains to people are raised as 'HR:<reason>'.

begin;

-- ----------------------------------------------------------------- tables --

create table if not exists public.hr_employees (
  id         uuid primary key default gen_random_uuid(),
  notion_id  text unique,
  name       text not null check (name <> ''),
  position   text not null default '',
  department text not null default '',
  status     text not null default 'Active' check (status in ('Active', 'Probation', 'On hold', 'Left')),
  start_date date,
  birthday   date,
  phone      text not null default '',
  -- The confirmed portal account with this address is this person's account.
  email      text not null default '' check (email = lower(email)),
  contract   text not null default '' check (contract in ('', 'Full-time', 'Part-time', 'Contract')),
  -- Annual leave set by hand; null follows the labour law (lib/hr/leave-law.ts).
  leave_set  numeric check (leave_set >= 0),
  -- Who answers this person's requests; null goes to the director.
  manager_id uuid references public.hr_employees (id) on delete set null check (manager_id <> id),
  -- Opens the payroll page (/team/hr/payroll) for this person; only the director sets it.
  accountant boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists hr_employees_email_idx on public.hr_employees (email) where email <> '';
create index if not exists hr_employees_manager_idx on public.hr_employees (manager_id);

-- Apart from hr_employees so the pages of the team and its managers never
-- have a reason to read it.
create table if not exists public.hr_private (
  employee_id uuid primary key references public.hr_employees (id) on delete cascade,
  salary      numeric not null default 0 check (salary >= 0),
  bank        text not null default '',
  notes       text not null default ''
);

create table if not exists public.hr_leaves (
  id          uuid primary key default gen_random_uuid(),
  notion_id   text unique,
  employee_id uuid not null references public.hr_employees (id) on delete restrict,
  type        text not null check (type in ('Annual', 'Sick', 'Unpaid', 'Emergency', 'Remote')),
  start_date  date not null,
  end_date    date not null,
  days        numeric not null check (days >= 0),
  status      text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected', 'Cancelled')),
  -- Whose answer a pending request is waiting for.
  stage       text not null default 'manager' check (stage in ('manager', 'director')),
  reason      text not null default '',
  reply       text not null default '',
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  text not null default '',
  check (end_date >= start_date)
);
create index if not exists hr_leaves_employee_idx on public.hr_leaves (employee_id, start_date desc);

create table if not exists public.hr_payroll (
  id           uuid primary key default gen_random_uuid(),
  notion_id    text unique,
  employee_id  uuid not null references public.hr_employees (id) on delete restrict,
  month        text not null check (month ~ '^\d{4}-\d{2}$'),
  base         numeric not null default 0,
  bonus        numeric not null default 0,
  overtime     numeric not null default 0,
  penalty_days numeric not null default 0,
  deductions   numeric not null default 0,
  final        boolean not null default false,
  transfer     text not null default 'Not started' check (transfer in ('Not started', 'Submitted to bank', 'Done')),
  notes        text not null default '',
  unique (employee_id, month)
);

create table if not exists public.hr_holidays (
  day  date primary key,
  name text not null check (name <> '')
);

-- Every change, who made it and when. The site can add to it, never edit it.
create table if not exists public.hr_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       text not null,
  actor_name  text not null default '',
  action      text not null,
  employee_id uuid,
  leave_id    uuid,
  details     jsonb not null default '{}'::jsonb
);
create index if not exists hr_log_at_idx on public.hr_log (at desc);
create index if not exists hr_log_leave_idx on public.hr_log (leave_id);

do $$
declare t text;
begin
  foreach t in array array['hr_employees','hr_private','hr_leaves','hr_payroll','hr_holidays','hr_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert on public.%I to service_role', t);
    if t <> 'hr_log' then
      execute format('grant update on public.%I to service_role', t);
    end if;
  end loop;
end $$;
grant delete on public.hr_holidays to service_role;

-- -------------------------------------------------------------- functions --

-- Working days, both ends included: no Friday, Saturday or public holiday.
create or replace function public.hr_days(p_start date, p_end date) returns integer
language sql stable security invoker set search_path = ''
as $$
  select count(*)::integer
    from generate_series(p_start::timestamp, p_end::timestamp, interval '1 day') d
   where extract(dow from d) not in (5, 6)
     and not exists (select 1 from public.hr_holidays h where h.day = d::date);
$$;

-- A new request, or (p_director) a leave the director records for someone.
-- p_allowance: this person's annual leave that year; null when they have none.
create or replace function public.hr_request_leave(
  p_employee uuid, p_type text, p_start date, p_end date, p_reason text, p_allowance numeric,
  p_actor text, p_actor_name text, p_director boolean default false, p_approve boolean default false
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  e public.hr_employees;
  v_days integer;
  v_used numeric;
  v_casual numeric;
  v_id uuid;
  v_ok boolean := p_director and p_approve;
begin
  -- Two requests sent together are checked one after the other.
  perform pg_advisory_xact_lock(hashtextextended('hr_leave:' || p_employee::text, 0));
  select * into e from public.hr_employees where id = p_employee;
  if not found or e.status not in ('Active', 'Probation') then raise exception 'HR:employee'; end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 366 then raise exception 'HR:range'; end if;

  v_days := public.hr_days(p_start, p_end);
  if v_days = 0 then raise exception 'HR:no_days'; end if;
  if exists (select 1 from public.hr_leaves l
              where l.employee_id = p_employee and l.status in ('Pending', 'Approved')
                and l.start_date <= p_end and l.end_date >= p_start) then
    raise exception 'HR:overlap';
  end if;

  if p_type in ('Annual', 'Emergency') and not p_director then
    if p_allowance is null then raise exception 'HR:no_annual'; end if;
    if extract(year from p_start) <> extract(year from p_end) then raise exception 'HR:year'; end if;
    select coalesce(sum(l.days), 0), coalesce(sum(l.days) filter (where l.type = 'Emergency'), 0)
      into v_used, v_casual
      from public.hr_leaves l
     where l.employee_id = p_employee and l.type in ('Annual', 'Emergency')
       and l.status in ('Pending', 'Approved')
       and extract(year from l.start_date) = extract(year from p_start);
    if v_used + v_days > p_allowance then raise exception 'HR:balance'; end if;
    if p_type = 'Emergency' and v_casual + v_days > 7 then raise exception 'HR:casual'; end if;
  end if;

  insert into public.hr_leaves (employee_id, type, start_date, end_date, days, reason, stage, status, decided_at, decided_by)
  values (p_employee, p_type, p_start, p_end, v_days, left(coalesce(p_reason, ''), 2000),
          case when e.manager_id is null or p_director then 'director' else 'manager' end,
          case when v_ok then 'Approved' else 'Pending' end,
          case when v_ok then now() end, case when v_ok then p_actor_name else '' end)
  returning id into v_id;

  insert into public.hr_log (actor, actor_name, action, employee_id, leave_id, details)
  values (p_actor, p_actor_name, case when v_ok then 'leave.recorded' else 'leave.requested' end, p_employee, v_id,
          jsonb_build_object('type', p_type, 'start', p_start, 'end', p_end, 'days', v_days));
  return v_id;
end $$;

-- The answer to a pending request. A manager answers only their own direct
-- reports, and must say why when refusing. Unpaid leave costs money, so a
-- manager's yes sends it on to the director. Returns what it became.
create or replace function public.hr_decide_leave(
  p_leave uuid, p_approve boolean, p_reply text,
  p_actor text, p_actor_name text, p_actor_employee uuid, p_director boolean default false
) returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  l public.hr_leaves;
  v_manager uuid;
  v_reply text := left(btrim(coalesce(p_reply, '')), 2000);
  v_action text;
begin
  select * into l from public.hr_leaves where id = p_leave for update;
  if not found then raise exception 'HR:missing'; end if;
  if not p_director then
    select manager_id into v_manager from public.hr_employees where id = l.employee_id;
    if p_actor_employee is null or v_manager is distinct from p_actor_employee or l.employee_id = p_actor_employee then
      raise exception 'HR:forbidden';
    end if;
  end if;
  if l.status <> 'Pending' or (not p_director and l.stage <> 'manager') then raise exception 'HR:done'; end if;
  if not p_approve and not p_director and v_reply = '' then raise exception 'HR:reply'; end if;

  if p_approve and not p_director and l.type = 'Unpaid' then
    update public.hr_leaves set stage = 'director', reply = v_reply where id = p_leave;
    v_action := 'leave.forwarded';
  else
    update public.hr_leaves
       set status = case when p_approve then 'Approved' else 'Rejected' end,
           reply = case when v_reply = '' then reply else v_reply end,
           decided_at = now(), decided_by = p_actor_name
     where id = p_leave;
    v_action := case when p_approve then 'leave.approved' else 'leave.rejected' end;
  end if;

  insert into public.hr_log (actor, actor_name, action, employee_id, leave_id, details)
  values (p_actor, p_actor_name, v_action, l.employee_id, p_leave,
          jsonb_build_object('type', l.type, 'start', l.start_date, 'end', l.end_date, 'days', l.days, 'reply', v_reply));
  return v_action;
end $$;

-- People withdraw their own pending request; the director can also cancel an
-- approved leave, which gives the days back.
create or replace function public.hr_cancel_leave(
  p_leave uuid, p_actor text, p_actor_name text, p_actor_employee uuid, p_director boolean default false
) returns void
language plpgsql security invoker set search_path = ''
as $$
declare l public.hr_leaves;
begin
  select * into l from public.hr_leaves where id = p_leave for update;
  if not found then raise exception 'HR:missing'; end if;
  if not p_director and l.employee_id is distinct from p_actor_employee then raise exception 'HR:forbidden'; end if;
  if l.status <> 'Pending' and not (p_director and l.status = 'Approved') then raise exception 'HR:done'; end if;
  update public.hr_leaves set status = 'Cancelled', decided_at = now(), decided_by = p_actor_name where id = p_leave;
  insert into public.hr_log (actor, actor_name, action, employee_id, leave_id, details)
  values (p_actor, p_actor_name, 'leave.cancelled', l.employee_id, p_leave,
          jsonb_build_object('type', l.type, 'start', l.start_date, 'end', l.end_date, 'days', l.days));
end $$;

-- Adds (p_id null) or edits one person, both tables together.
create or replace function public.hr_save_employee(p_id uuid, p_data jsonb, p_actor text, p_actor_name text) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_before jsonb;
  v_after jsonb;
  v_up uuid := nullif(p_data ->> 'manager_id', '')::uuid;
  v_steps integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('hr_employees', 0));
  -- No one may end up above their own manager.
  while v_up is not null and v_steps < 50 loop
    if v_up = v_id then raise exception 'HR:manager_loop'; end if;
    select manager_id into v_up from public.hr_employees where id = v_up;
    v_steps := v_steps + 1;
  end loop;

  if p_id is null then
    insert into public.hr_employees (id, name) values (v_id, p_data ->> 'name');
    insert into public.hr_private (employee_id) values (v_id);
  else
    select to_jsonb(e) || (to_jsonb(p) - 'employee_id') into v_before
      from public.hr_employees e join public.hr_private p on p.employee_id = e.id where e.id = v_id;
    if v_before is null then raise exception 'HR:missing'; end if;
  end if;

  update public.hr_employees set
    name = p_data ->> 'name', position = coalesce(p_data ->> 'position', ''),
    department = coalesce(p_data ->> 'department', ''), status = p_data ->> 'status',
    start_date = (p_data ->> 'start_date')::date, birthday = (p_data ->> 'birthday')::date,
    phone = coalesce(p_data ->> 'phone', ''), email = lower(coalesce(p_data ->> 'email', '')),
    contract = coalesce(p_data ->> 'contract', ''), leave_set = (p_data ->> 'leave_set')::numeric,
    manager_id = nullif(p_data ->> 'manager_id', '')::uuid,
    accountant = coalesce((p_data ->> 'accountant')::boolean, false), updated_at = now()
   where id = v_id;
  update public.hr_private set
    salary = coalesce((p_data ->> 'salary')::numeric, 0), bank = coalesce(p_data ->> 'bank', ''),
    notes = coalesce(p_data ->> 'notes', '')
   where employee_id = v_id;

  select to_jsonb(e) || (to_jsonb(p) - 'employee_id') into v_after
    from public.hr_employees e join public.hr_private p on p.employee_id = e.id where e.id = v_id;
  insert into public.hr_log (actor, actor_name, action, employee_id, details)
  select p_actor, p_actor_name, case when p_id is null then 'employee.added' else 'employee.edited' end, v_id,
         jsonb_build_object('fields', case when p_id is null then '[]'::jsonb else coalesce(
           (select jsonb_agg(k order by k) from jsonb_object_keys(v_after) k
             where k <> 'updated_at' and v_after -> k is distinct from v_before -> k), '[]'::jsonb) end);
  return v_id;
end $$;

-- One draft line per working person with a salary who has none that month.
create or replace function public.hr_prepare_month(p_month text, p_actor text, p_actor_name text) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare n integer;
begin
  insert into public.hr_payroll (employee_id, month, base)
  select e.id, p_month, p.salary
    from public.hr_employees e join public.hr_private p on p.employee_id = e.id
   where e.status in ('Active', 'Probation') and p.salary > 0
  on conflict (employee_id, month) do nothing;
  get diagnostics n = row_count;
  if n > 0 then
    insert into public.hr_log (actor, actor_name, action, details)
    values (p_actor, p_actor_name, 'payroll.prepared', jsonb_build_object('month', p_month, 'rows', n));
  end if;
  return n;
end $$;

create or replace function public.hr_save_payroll(p_id uuid, p_data jsonb, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare r public.hr_payroll;
begin
  update public.hr_payroll set
    bonus = (p_data ->> 'bonus')::numeric, overtime = (p_data ->> 'overtime')::numeric,
    penalty_days = (p_data ->> 'penalty_days')::numeric, deductions = (p_data ->> 'deductions')::numeric,
    transfer = p_data ->> 'transfer', final = (p_data ->> 'final')::boolean, notes = coalesce(p_data ->> 'notes', '')
   where id = p_id returning * into r;
  if not found then raise exception 'HR:missing'; end if;
  insert into public.hr_log (actor, actor_name, action, employee_id, details)
  values (p_actor, p_actor_name, 'payroll.edited', r.employee_id, jsonb_build_object('month', r.month));
end $$;

create or replace function public.hr_mark_month(p_month text, p_transfer text, p_actor text, p_actor_name text) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare n integer;
begin
  update public.hr_payroll set transfer = p_transfer where month = p_month and transfer <> p_transfer;
  get diagnostics n = row_count;
  if n > 0 then
    insert into public.hr_log (actor, actor_name, action, details)
    values (p_actor, p_actor_name, 'payroll.marked', jsonb_build_object('month', p_month, 'transfer', p_transfer, 'rows', n));
  end if;
  return n;
end $$;

-- Adds or renames a public holiday; a null name removes it. Requests already
-- there that cover the day are counted again, so the day goes back to the
-- balance. Rows copied from Notion keep the days they came with.
create or replace function public.hr_set_holiday(p_day date, p_name text, p_actor text, p_actor_name text) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare n integer;
begin
  if p_name is null then
    delete from public.hr_holidays where day = p_day;
  else
    insert into public.hr_holidays (day, name) values (p_day, p_name)
    on conflict (day) do update set name = excluded.name;
  end if;
  update public.hr_leaves l set days = public.hr_days(l.start_date, l.end_date)
   where l.start_date <= p_day and l.end_date >= p_day and l.status in ('Pending', 'Approved')
     and l.notion_id is null and l.days <> public.hr_days(l.start_date, l.end_date);
  get diagnostics n = row_count;
  insert into public.hr_log (actor, actor_name, action, details)
  values (p_actor, p_actor_name, case when p_name is null then 'holiday.removed' else 'holiday.saved' end,
          jsonb_build_object('day', p_day, 'name', p_name, 'leaves', n));
  return n;
end $$;

-- The one-time copy from Notion: all of it or none of it, and only into
-- empty tables, so pressing the button twice cannot double anything.
create or replace function public.hr_import(p_data jsonb, p_actor text, p_actor_name text) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  v_people integer;
  v_leaves integer;
  v_payroll integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('hr_employees', 0));
  if exists (select 1 from public.hr_employees) then raise exception 'HR:imported'; end if;

  insert into public.hr_employees (notion_id, name, position, department, status, start_date, birthday, phone, email, contract, leave_set)
  select x.notion_id, x.name, x.position, x.department, x.status, x.start_date, x.birthday, x.phone, lower(x.email), x.contract, x.leave_set
    from jsonb_to_recordset(p_data -> 'people') as x(notion_id text, name text, position text, department text, status text,
         start_date date, birthday date, phone text, email text, contract text, leave_set numeric);
  get diagnostics v_people = row_count;

  insert into public.hr_private (employee_id, salary, bank, notes)
  select e.id, x.salary, x.bank, x.notes
    from jsonb_to_recordset(p_data -> 'people') as x(notion_id text, salary numeric, bank text, notes text)
    join public.hr_employees e on e.notion_id = x.notion_id;

  insert into public.hr_leaves (notion_id, employee_id, type, start_date, end_date, days, status, stage, reason, reply, created_at)
  select x.notion_id, e.id, x.type, x.start_date, x.end_date, x.days, x.status, 'director', x.reason, x.reply, x.created_at
    from jsonb_to_recordset(p_data -> 'leaves') as x(notion_id text, employee text, type text, start_date date, end_date date,
         days numeric, status text, reason text, reply text, created_at timestamptz)
    join public.hr_employees e on e.notion_id = x.employee;
  get diagnostics v_leaves = row_count;

  insert into public.hr_payroll (notion_id, employee_id, month, base, bonus, overtime, penalty_days, deductions, final, transfer, notes)
  select x.notion_id, e.id, x.month, x.base, x.bonus, x.overtime, x.penalty_days, x.deductions, x.final, x.transfer, x.notes
    from jsonb_to_recordset(p_data -> 'payroll') as x(notion_id text, employee text, month text, base numeric, bonus numeric,
         overtime numeric, penalty_days numeric, deductions numeric, final boolean, transfer text, notes text)
    join public.hr_employees e on e.notion_id = x.employee;
  get diagnostics v_payroll = row_count;

  insert into public.hr_log (actor, actor_name, action, details)
  values (p_actor, p_actor_name, 'import', jsonb_build_object('people', v_people, 'leaves', v_leaves, 'payroll', v_payroll,
          'skipped', coalesce(p_data -> 'skipped', '[]'::jsonb)));
  return jsonb_build_object('people', v_people, 'leaves', v_leaves, 'payroll', v_payroll);
end $$;

-- Functions are open to everyone by default; these are the server's alone.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in ('hr_days','hr_request_leave','hr_decide_leave','hr_cancel_leave',
       'hr_save_employee','hr_prepare_month','hr_save_payroll','hr_mark_month','hr_set_holiday','hr_import')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

commit;
