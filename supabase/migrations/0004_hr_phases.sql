-- الموارد البشرية، باقي المراحل: letters and documents, attendance and
-- penalties, full payroll, loans, assets, notices and the HR settings.
-- Run once in the Supabase SQL editor, after 0003_hr.sql and before deploying
-- the pages that use it. Running it again changes nothing.
--
-- Same rules as 0003: row level security on and no policy, so only the site's
-- server reads or writes; the functions check again who may do what, and add
-- to hr_log (never an amount). Errors are raised as 'HR:<reason>'.

begin;

-- ----------------------------------------------------------------- tables --

-- The rules and company details, one row a version: a past month keeps the
-- rules it had. The rules of a day are the newest row with from_day <= it.
create table if not exists public.hr_settings (
  id         bigint generated always as identity primary key,
  from_day   date not null,
  data       jsonb not null check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  created_by text not null default ''
);

-- Official details, apart from what the team's pages read.
create table if not exists public.hr_details (
  employee_id  uuid primary key references public.hr_employees (id) on delete cascade,
  national_id  text not null default '' check (national_id ~ '^(\d{14})?$'),
  insurance_no text not null default '',
  -- The wage social insurance is paid on; null when not insured by KMPN.
  insured_wage numeric check (insured_wage >= 0),
  end_date     date,
  -- Whether attendance follows this person; '' goes by the employment type.
  clocks       text not null default '' check (clocks in ('', 'yes', 'no'))
);

create table if not exists public.hr_documents (
  id          uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.hr_employees (id) on delete restrict,
  kind        text not null,
  name        text not null check (name <> ''),
  -- The file in the private bucket hr-docs, always under the person's own id.
  path        text not null unique,
  size        integer not null default 0,
  expires_on  date,
  uploaded_by text not null default '',
  created_at  timestamptz not null default now(),
  check (path like employee_id::text || '/%')
);
create index if not exists hr_documents_employee_idx on public.hr_documents (employee_id);

create table if not exists public.hr_letter_templates (
  id          uuid primary key default gen_random_uuid(),
  key         text unique,
  lang        text not null check (lang in ('ar', 'en')),
  title       text not null check (title <> ''),
  body        text not null,
  -- Whether people can ask for it from their own page.
  requestable boolean not null default false,
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);

create table if not exists public.hr_letters (
  id          uuid primary key default gen_random_uuid(),
  no          bigint generated always as identity,
  employee_id uuid not null references public.hr_employees (id) on delete restrict,
  request_id  uuid,
  lang        text not null check (lang in ('ar', 'en')),
  title       text not null,
  -- The words as issued; editing a template later does not touch them.
  body        text not null,
  issued_on   date not null,
  issued_by   text not null default '',
  voided_at   timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists hr_letters_employee_idx on public.hr_letters (employee_id);

-- Everything people ask for that is not a leave.
create table if not exists public.hr_requests (
  id          uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.hr_employees (id) on delete restrict,
  kind        text not null check (kind in ('correction', 'permission', 'overtime', 'expense', 'loan', 'letter')),
  day         date,
  data        jsonb not null default '{}'::jsonb,
  reason      text not null default '',
  status      text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected', 'Cancelled')),
  stage       text not null default 'manager' check (stage in ('manager', 'director')),
  reply       text not null default '',
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  text not null default ''
);
create index if not exists hr_requests_employee_idx on public.hr_requests (employee_id, created_at desc);

create table if not exists public.hr_attendance (
  id          uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.hr_employees (id) on delete restrict,
  day         date not null,
  in_at       timestamptz,
  out_at      timestamptz,
  source      text not null default 'self' check (source in ('self', 'correction', 'director')),
  -- How the place was checked: 'network', 'place', 'home' or nothing.
  checked     text not null default '',
  unique (employee_id, day),
  check (out_at is null or in_at is null or out_at > in_at)
);
create index if not exists hr_attendance_day_idx on public.hr_attendance (day);

-- The director's decision on one day's lateness, early leaving or absence, or
-- a penalty written by hand. Only an approved one reaches the payroll.
create table if not exists public.hr_penalties (
  id          uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.hr_employees (id) on delete restrict,
  day         date not null,
  area        text not null check (area in ('late', 'early', 'absent', 'missing_out', 'manual')),
  minutes     integer not null default 0,
  days        numeric not null check (days >= 0 and days <= 5),
  status      text not null check (status in ('Approved', 'Waived')),
  reason      text not null default '',
  decided_by  text not null default '',
  created_at  timestamptz not null default now()
);
create unique index if not exists hr_penalties_day_idx on public.hr_penalties (employee_id, day, area) where area <> 'manual';

-- Bonuses, deductions, allowances and repaid expenses with their reason.
create table if not exists public.hr_pay_items (
  id          uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.hr_employees (id) on delete restrict,
  kind        text not null check (kind in ('bonus', 'allowance', 'deduction', 'expense')),
  label       text not null check (label <> ''),
  amount      numeric not null check (amount > 0),
  month       text not null check (month ~ '^\d{4}-\d{2}$'),
  -- A monthly one repeats from `month` through `until` (null: no end).
  monthly     boolean not null default false,
  until       text check (until ~ '^\d{4}-\d{2}$'),
  request_id  uuid,
  created_at  timestamptz not null default now()
);
create index if not exists hr_pay_items_employee_idx on public.hr_pay_items (employee_id);

create table if not exists public.hr_loans (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null references public.hr_employees (id) on delete restrict,
  amount       numeric not null check (amount > 0),
  installments integer not null check (installments between 1 and 60),
  start_month  text not null check (start_month ~ '^\d{4}-\d{2}$'),
  status       text not null default 'Active' check (status in ('Active', 'Closed')),
  note         text not null default '',
  request_id   uuid,
  created_at   timestamptz not null default now()
);

alter table public.hr_payroll add column if not exists unpaid_days numeric not null default 0;
alter table public.hr_payroll add column if not exists insurance numeric not null default 0;
alter table public.hr_payroll add column if not exists tax numeric not null default 0;
-- [{label, kind, amount, loan?}] as they were that month; amounts carry their sign.
alter table public.hr_payroll add column if not exists items jsonb not null default '[]'::jsonb;

-- A month in here is closed: its pay no longer changes, and people see it.
create table if not exists public.hr_months (
  month     text primary key check (month ~ '^\d{4}-\d{2}$'),
  locked_at timestamptz not null default now(),
  locked_by text not null default ''
);

create table if not exists public.hr_assets (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (name <> ''),
  kind         text not null default '',
  brand        text not null default '',
  model        text not null default '',
  serial       text not null default '',
  status       text not null default 'Available' check (status in ('Available', 'Assigned', 'Repair', 'Retired')),
  bought_on    date,
  notes        text not null default '',
  created_at   timestamptz not null default now()
);
create unique index if not exists hr_assets_serial_idx on public.hr_assets (serial) where serial <> '';

create table if not exists public.hr_asset_moves (
  id          uuid primary key default gen_random_uuid(),
  asset_id    uuid not null references public.hr_assets (id) on delete restrict,
  employee_id uuid not null references public.hr_employees (id) on delete restrict,
  given_on    date not null,
  returned_on date,
  note        text not null default '',
  check (returned_on >= given_on)
);
create unique index if not exists hr_asset_moves_open_idx on public.hr_asset_moves (asset_id) where returned_on is null;

create table if not exists public.hr_notices (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (title <> ''),
  body       text not null default '',
  until      date,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['hr_settings','hr_details','hr_documents','hr_letter_templates','hr_letters','hr_requests','hr_attendance',
    'hr_penalties','hr_pay_items','hr_loans','hr_months','hr_assets','hr_asset_moves','hr_notices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert on public.%I to service_role', t);
    if t not in ('hr_settings', 'hr_months') then
      execute format('grant update on public.%I to service_role', t);
    end if;
  end loop;
end $$;
grant delete on public.hr_documents, public.hr_penalties, public.hr_pay_items, public.hr_notices to service_role;

-- A private bucket: files open only through links the server signs for a
-- minute, after checking who is asking.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hr-docs', 'hr-docs', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- -------------------------------------------------------------- functions --

create or replace function public.hr_note(p_actor text, p_actor_name text, p_action text, p_employee uuid, p_details jsonb) returns void
language sql security invoker set search_path = ''
as $$
  insert into public.hr_log (actor, actor_name, action, employee_id, details)
  values (p_actor, p_actor_name, p_action, p_employee, coalesce(p_details, '{}'::jsonb));
$$;

-- Raises when the month of a day (or a 'YYYY-MM') is closed. The shared lock
-- waits for a month that is being closed right now.
create or replace function public.hr_check_open(p_month text) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock_shared(hashtextextended('hr_month:' || p_month, 0));
  if exists (select 1 from public.hr_months m where m.month = p_month) then raise exception 'HR:locked'; end if;
end $$;

create or replace function public.hr_save_settings(p_data jsonb, p_from date, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if exists (select 1 from public.hr_months m where m.month >= to_char(p_from, 'YYYY-MM')) then raise exception 'HR:locked'; end if;
  insert into public.hr_settings (from_day, data, created_by) values (p_from, p_data, p_actor_name);
  perform public.hr_note(p_actor, p_actor_name, 'settings.saved', null, jsonb_build_object('from', p_from));
end $$;

create or replace function public.hr_save_details(p_employee uuid, p_data jsonb, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  insert into public.hr_details (employee_id, national_id, insurance_no, insured_wage, end_date, clocks)
  values (p_employee, coalesce(p_data ->> 'national_id', ''), coalesce(p_data ->> 'insurance_no', ''),
          (p_data ->> 'insured_wage')::numeric, (p_data ->> 'end_date')::date, coalesce(p_data ->> 'clocks', ''))
  on conflict (employee_id) do update set national_id = excluded.national_id, insurance_no = excluded.insurance_no,
    insured_wage = excluded.insured_wage, end_date = excluded.end_date, clocks = excluded.clocks;
  perform public.hr_note(p_actor, p_actor_name, 'details.saved', p_employee, null);
end $$;

create or replace function public.hr_add_document(p_employee uuid, p_data jsonb, p_actor text, p_actor_name text) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare v_id uuid;
begin
  insert into public.hr_documents (employee_id, kind, name, path, size, expires_on, uploaded_by)
  values (p_employee, p_data ->> 'kind', p_data ->> 'name', p_data ->> 'path', coalesce((p_data ->> 'size')::integer, 0),
          (p_data ->> 'expires_on')::date, p_actor_name)
  returning id into v_id;
  perform public.hr_note(p_actor, p_actor_name, 'document.added', p_employee, jsonb_build_object('kind', p_data ->> 'kind'));
  return v_id;
end $$;

-- Returns the file's path, for the server to delete the file itself.
create or replace function public.hr_remove_document(p_id uuid, p_actor text, p_actor_name text) returns text
language plpgsql security invoker set search_path = ''
as $$
declare d public.hr_documents;
begin
  delete from public.hr_documents where id = p_id returning * into d;
  if not found then raise exception 'HR:missing'; end if;
  perform public.hr_note(p_actor, p_actor_name, 'document.removed', d.employee_id, jsonb_build_object('kind', d.kind));
  return d.path;
end $$;

create or replace function public.hr_save_template(p_id uuid, p_data jsonb, p_actor text, p_actor_name text) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  insert into public.hr_letter_templates (id, lang, title, body, requestable, active)
  values (v_id, p_data ->> 'lang', p_data ->> 'title', p_data ->> 'body',
          coalesce((p_data ->> 'requestable')::boolean, false), coalesce((p_data ->> 'active')::boolean, true))
  on conflict (id) do update set lang = excluded.lang, title = excluded.title, body = excluded.body,
    requestable = excluded.requestable, active = excluded.active, updated_at = now();
  perform public.hr_note(p_actor, p_actor_name, 'template.saved', null, jsonb_build_object('title', p_data ->> 'title'));
  return v_id;
end $$;

-- Issues a letter; with p_request it is also the answer to that request.
create or replace function public.hr_issue_letter(p_employee uuid, p_request uuid, p_data jsonb, p_actor text, p_actor_name text) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare v_id uuid;
begin
  if p_request is not null then
    update public.hr_requests set status = 'Approved', decided_at = now(), decided_by = p_actor_name
     where id = p_request and employee_id = p_employee and kind = 'letter' and status = 'Pending';
    if not found then raise exception 'HR:done'; end if;
  end if;
  insert into public.hr_letters (employee_id, request_id, lang, title, body, issued_on, issued_by)
  values (p_employee, p_request, p_data ->> 'lang', p_data ->> 'title', p_data ->> 'body', (p_data ->> 'issued_on')::date, p_actor_name)
  returning id into v_id;
  perform public.hr_note(p_actor, p_actor_name, 'letter.issued', p_employee, jsonb_build_object('title', p_data ->> 'title'));
  return v_id;
end $$;

create or replace function public.hr_void_letter(p_id uuid, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare l public.hr_letters;
begin
  update public.hr_letters set voided_at = now() where id = p_id and voided_at is null returning * into l;
  if not found then raise exception 'HR:done'; end if;
  perform public.hr_note(p_actor, p_actor_name, 'letter.voided', l.employee_id, jsonb_build_object('title', l.title));
end $$;

-- Clocks someone in or out, by the database's own clock. Leaving after
-- midnight (before 5) closes the evening before. A later 'out' replaces it.
create or replace function public.hr_clock(p_employee uuid, p_out boolean, p_checked text, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_local timestamp := now() at time zone 'Africa/Cairo';
  v_day date := v_local::date;
begin
  perform pg_advisory_xact_lock(hashtextextended('hr_clock:' || p_employee::text, 0));
  if p_out then
    if extract(hour from v_local) < 5 and exists (select 1 from public.hr_attendance a
        where a.employee_id = p_employee and a.day = v_day - 1 and a.in_at is not null and a.out_at is null) then
      v_day := v_day - 1;
    end if;
    perform public.hr_check_open(to_char(v_day, 'YYYY-MM'));
    update public.hr_attendance set out_at = now(), checked = p_checked
     where employee_id = p_employee and day = v_day and in_at is not null and source = 'self';
    if not found then raise exception 'HR:not_in'; end if;
  else
    perform public.hr_check_open(to_char(v_day, 'YYYY-MM'));
    if exists (select 1 from public.hr_attendance a where a.employee_id = p_employee and a.day = v_day) then
      raise exception 'HR:clocked';
    end if;
    insert into public.hr_attendance (employee_id, day, in_at, checked) values (p_employee, v_day, now(), p_checked);
  end if;
end $$;

-- Writes a day's times (a correction, or the director's hand). The decisions
-- made on the old times go away, so the day is judged again.
create or replace function public.hr_set_attendance(p_employee uuid, p_day date, p_in text, p_out text, p_source text, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_in timestamptz := (p_day::text || ' ' || nullif(p_in, ''))::timestamp at time zone 'Africa/Cairo';
  v_out timestamptz := (p_day::text || ' ' || nullif(p_out, ''))::timestamp at time zone 'Africa/Cairo';
begin
  if p_day > (now() at time zone 'Africa/Cairo')::date then raise exception 'HR:range'; end if;
  if v_in is null or (v_out is not null and v_out <= v_in) then raise exception 'HR:times'; end if;
  perform public.hr_check_open(to_char(p_day, 'YYYY-MM'));
  insert into public.hr_attendance (employee_id, day, in_at, out_at, source) values (p_employee, p_day, v_in, v_out, p_source)
  on conflict (employee_id, day) do update set in_at = excluded.in_at, out_at = excluded.out_at, source = excluded.source, checked = '';
  delete from public.hr_penalties where employee_id = p_employee and day = p_day and area <> 'manual';
  perform public.hr_note(p_actor, p_actor_name, 'attendance.set', p_employee, jsonb_build_object('day', p_day));
end $$;

-- The director's yes or no to a day's penalty, or one written by hand.
create or replace function public.hr_set_penalty(p_employee uuid, p_day date, p_area text, p_minutes integer, p_days numeric,
  p_status text, p_reason text, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  perform public.hr_check_open(to_char(p_day, 'YYYY-MM'));
  if p_area = 'manual' and btrim(coalesce(p_reason, '')) = '' then raise exception 'HR:reply'; end if;
  insert into public.hr_penalties (employee_id, day, area, minutes, days, status, reason, decided_by)
  values (p_employee, p_day, p_area, p_minutes, p_days, p_status, left(coalesce(p_reason, ''), 500), p_actor_name)
  on conflict (employee_id, day, area) where area <> 'manual' do update set minutes = excluded.minutes, days = excluded.days,
    status = excluded.status, reason = excluded.reason, decided_by = excluded.decided_by, created_at = now();
  perform public.hr_note(p_actor, p_actor_name, case when p_status = 'Approved' then 'penalty.approved' else 'penalty.waived' end,
    p_employee, jsonb_build_object('day', p_day, 'area', p_area));
end $$;

-- Takes a decision back; the day waits for one again.
create or replace function public.hr_undo_penalty(p_id uuid, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare p public.hr_penalties;
begin
  delete from public.hr_penalties where id = p_id returning * into p;
  if not found then raise exception 'HR:missing'; end if;
  perform public.hr_check_open(to_char(p.day, 'YYYY-MM'));
  perform public.hr_note(p_actor, p_actor_name, 'penalty.undone', p.employee_id, jsonb_build_object('day', p.day, 'area', p.area));
end $$;

-- A new request. Money and letters go straight to the director. p_limit: the
-- permission minutes allowed in the month.
create or replace function public.hr_ask(p_employee uuid, p_kind text, p_day date, p_data jsonb, p_reason text, p_limit numeric,
  p_actor text, p_actor_name text) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  e public.hr_employees;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('hr_ask:' || p_employee::text, 0));
  select * into e from public.hr_employees where id = p_employee;
  if not found or e.status not in ('Active', 'Probation') then raise exception 'HR:employee'; end if;
  if p_kind in ('correction', 'permission', 'overtime') then
    if p_day is null then raise exception 'HR:range'; end if;
    perform public.hr_check_open(to_char(p_day, 'YYYY-MM'));
    if exists (select 1 from public.hr_requests r where r.employee_id = p_employee and r.kind = p_kind and r.day = p_day
                and (r.status = 'Pending' or (r.status = 'Approved' and p_kind <> 'correction'))) then
      raise exception 'HR:overlap';
    end if;
  elsif p_kind in ('loan', 'letter') and exists (select 1 from public.hr_requests r
      where r.employee_id = p_employee and r.kind = p_kind and r.status = 'Pending' and r.data = p_data) then
    raise exception 'HR:asked';
  end if;
  if p_kind = 'permission' and (p_data ->> 'minutes')::numeric + (
      select coalesce(sum((r.data ->> 'minutes')::numeric), 0) from public.hr_requests r
       where r.employee_id = p_employee and r.kind = 'permission' and r.status in ('Pending', 'Approved')
         and date_trunc('month', r.day) = date_trunc('month', p_day)) > p_limit then
    raise exception 'HR:permission';
  end if;
  insert into public.hr_requests (employee_id, kind, day, data, reason, stage)
  values (p_employee, p_kind, p_day, p_data, left(coalesce(p_reason, ''), 2000),
          case when e.manager_id is null or p_kind in ('expense', 'loan', 'letter') then 'director' else 'manager' end)
  returning id into v_id;
  perform public.hr_note(p_actor, p_actor_name, 'request.sent', p_employee, jsonb_build_object('kind', p_kind, 'day', p_day));
  return v_id;
end $$;

-- The answer, and what a yes does: a correction writes the day's times, an
-- expense goes on the first open month's pay, a loan starts. A manager's yes
-- to overtime (money) goes on to the director.
create or replace function public.hr_answer_request(p_id uuid, p_approve boolean, p_reply text,
  p_actor text, p_actor_name text, p_actor_employee uuid, p_director boolean default false) returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  r public.hr_requests;
  v_manager uuid;
  v_reply text := left(btrim(coalesce(p_reply, '')), 2000);
  v_month text;
  v_action text;
begin
  select * into r from public.hr_requests where id = p_id for update;
  if not found then raise exception 'HR:missing'; end if;
  if not p_director then
    select manager_id into v_manager from public.hr_employees where id = r.employee_id;
    if p_actor_employee is null or v_manager is distinct from p_actor_employee or r.employee_id = p_actor_employee then
      raise exception 'HR:forbidden';
    end if;
  end if;
  if r.status <> 'Pending' or (not p_director and r.stage <> 'manager') then raise exception 'HR:done'; end if;
  if not p_approve and not p_director and v_reply = '' then raise exception 'HR:reply'; end if;
  if p_approve and r.kind = 'letter' then raise exception 'HR:letter'; end if;
  if p_approve and r.day is not null then perform public.hr_check_open(to_char(r.day, 'YYYY-MM')); end if;

  if p_approve and not p_director and r.kind = 'overtime' then
    update public.hr_requests set stage = 'director', reply = v_reply where id = p_id;
    v_action := 'request.forwarded';
  else
    update public.hr_requests set status = case when p_approve then 'Approved' else 'Rejected' end,
           reply = case when v_reply = '' then reply else v_reply end, decided_at = now(), decided_by = p_actor_name
     where id = p_id;
    v_action := case when p_approve then 'request.approved' else 'request.rejected' end;
    if p_approve and r.kind = 'correction' then
      perform public.hr_set_attendance(r.employee_id, r.day, r.data ->> 'in', r.data ->> 'out', 'correction', p_actor, p_actor_name);
    elsif p_approve and r.kind = 'permission' then
      delete from public.hr_penalties where employee_id = r.employee_id and day = r.day and area in ('late', 'early');
    elsif p_approve and r.kind = 'expense' then
      v_month := to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM');
      while exists (select 1 from public.hr_months m where m.month = v_month) loop
        v_month := to_char((v_month || '-01')::date + interval '1 month', 'YYYY-MM');
      end loop;
      perform public.hr_check_open(v_month);
      insert into public.hr_pay_items (employee_id, kind, label, amount, month, request_id)
      values (r.employee_id, 'expense', r.data ->> 'label', (r.data ->> 'amount')::numeric, v_month, p_id);
    elsif p_approve and r.kind = 'loan' then
      insert into public.hr_loans (employee_id, amount, installments, start_month, request_id)
      values (r.employee_id, (r.data ->> 'amount')::numeric, (r.data ->> 'installments')::integer, r.data ->> 'start_month', p_id);
    end if;
  end if;
  perform public.hr_note(p_actor, p_actor_name, v_action, r.employee_id, jsonb_build_object('kind', r.kind, 'day', r.day));
  return v_action;
end $$;

create or replace function public.hr_withdraw_request(p_id uuid, p_actor text, p_actor_name text, p_actor_employee uuid) returns void
language plpgsql security invoker set search_path = ''
as $$
declare r public.hr_requests;
begin
  select * into r from public.hr_requests where id = p_id for update;
  if not found then raise exception 'HR:missing'; end if;
  if r.employee_id is distinct from p_actor_employee then raise exception 'HR:forbidden'; end if;
  if r.status <> 'Pending' then raise exception 'HR:done'; end if;
  update public.hr_requests set status = 'Cancelled', decided_at = now(), decided_by = p_actor_name where id = p_id;
  perform public.hr_note(p_actor, p_actor_name, 'request.cancelled', r.employee_id, jsonb_build_object('kind', r.kind, 'day', r.day));
end $$;

create or replace function public.hr_add_item(p_employee uuid, p_data jsonb, p_actor text, p_actor_name text) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare v_id uuid;
begin
  perform public.hr_check_open(p_data ->> 'month');
  insert into public.hr_pay_items (employee_id, kind, label, amount, month, monthly)
  values (p_employee, p_data ->> 'kind', p_data ->> 'label', (p_data ->> 'amount')::numeric, p_data ->> 'month',
          coalesce((p_data ->> 'monthly')::boolean, false))
  returning id into v_id;
  perform public.hr_note(p_actor, p_actor_name, 'item.added', p_employee,
    jsonb_build_object('kind', p_data ->> 'kind', 'month', p_data ->> 'month'));
  return v_id;
end $$;

-- Stops a monthly item before p_month, or removes one that has not been paid.
create or replace function public.hr_end_item(p_id uuid, p_month text, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare i public.hr_pay_items;
begin
  select * into i from public.hr_pay_items where id = p_id for update;
  if not found then raise exception 'HR:missing'; end if;
  perform public.hr_check_open(p_month);
  if i.monthly and i.month < p_month then
    update public.hr_pay_items set until = to_char((p_month || '-01')::date - 1, 'YYYY-MM') where id = p_id;
  else
    perform public.hr_check_open(i.month);
    delete from public.hr_pay_items where id = p_id;
  end if;
  perform public.hr_note(p_actor, p_actor_name, 'item.ended', i.employee_id, jsonb_build_object('kind', i.kind, 'month', p_month));
end $$;

create or replace function public.hr_close_loan(p_id uuid, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare l public.hr_loans;
begin
  update public.hr_loans set status = 'Closed' where id = p_id and status = 'Active' returning * into l;
  if not found then raise exception 'HR:done'; end if;
  perform public.hr_note(p_actor, p_actor_name, 'loan.closed', l.employee_id, null);
end $$;

-- The three payroll functions of 0003 again, now refusing a closed month and
-- keeping the new columns.
create or replace function public.hr_prepare_month(p_month text, p_actor text, p_actor_name text) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare n integer;
begin
  perform public.hr_check_open(p_month);
  insert into public.hr_payroll (employee_id, month, base)
  select e.id, p_month, p.salary
    from public.hr_employees e join public.hr_private p on p.employee_id = e.id
   where e.status in ('Active', 'Probation') and p.salary > 0
  on conflict (employee_id, month) do nothing;
  get diagnostics n = row_count;
  if n > 0 then
    perform public.hr_note(p_actor, p_actor_name, 'payroll.prepared', null, jsonb_build_object('month', p_month, 'rows', n));
  end if;
  return n;
end $$;

create or replace function public.hr_save_payroll(p_id uuid, p_data jsonb, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare r public.hr_payroll;
begin
  select * into r from public.hr_payroll where id = p_id for update;
  if not found then raise exception 'HR:missing'; end if;
  perform public.hr_check_open(r.month);
  update public.hr_payroll set
    bonus = (p_data ->> 'bonus')::numeric, overtime = (p_data ->> 'overtime')::numeric,
    penalty_days = (p_data ->> 'penalty_days')::numeric, deductions = (p_data ->> 'deductions')::numeric,
    unpaid_days = coalesce((p_data ->> 'unpaid_days')::numeric, unpaid_days),
    insurance = coalesce((p_data ->> 'insurance')::numeric, insurance), tax = coalesce((p_data ->> 'tax')::numeric, tax),
    transfer = p_data ->> 'transfer', final = (p_data ->> 'final')::boolean, notes = coalesce(p_data ->> 'notes', '')
   where id = p_id;
  perform public.hr_note(p_actor, p_actor_name, 'payroll.edited', r.employee_id, jsonb_build_object('month', r.month));
end $$;

-- Puts what the system worked out on the month's lines that are not final. A
-- key left out of a line keeps what is there.
create or replace function public.hr_fill_month(p_month text, p_rows jsonb, p_actor text, p_actor_name text) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare n integer;
begin
  perform public.hr_check_open(p_month);
  update public.hr_payroll r set
    overtime = coalesce((x ->> 'overtime')::numeric, r.overtime), penalty_days = coalesce((x ->> 'penalty_days')::numeric, r.penalty_days),
    unpaid_days = coalesce((x ->> 'unpaid_days')::numeric, r.unpaid_days), insurance = coalesce((x ->> 'insurance')::numeric, r.insurance),
    tax = coalesce((x ->> 'tax')::numeric, r.tax), items = coalesce(x -> 'items', r.items)
    from jsonb_array_elements(p_rows) x
   where r.id = (x ->> 'id')::uuid and r.month = p_month and not r.final;
  get diagnostics n = row_count;
  perform public.hr_note(p_actor, p_actor_name, 'payroll.filled', null, jsonb_build_object('month', p_month, 'rows', n));
  return n;
end $$;

-- Closes a month for good: later corrections go on the next one.
create or replace function public.hr_lock_month(p_month text, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('hr_month:' || p_month, 0));
  if exists (select 1 from public.hr_months m where m.month = p_month) then raise exception 'HR:locked'; end if;
  if not exists (select 1 from public.hr_payroll r where r.month = p_month) then raise exception 'HR:missing'; end if;
  if exists (select 1 from public.hr_payroll r where r.month = p_month and not r.final) then raise exception 'HR:not_final'; end if;
  insert into public.hr_months (month, locked_by) values (p_month, p_actor_name);
  perform public.hr_note(p_actor, p_actor_name, 'payroll.locked', null, jsonb_build_object('month', p_month));
end $$;

create or replace function public.hr_save_asset(p_id uuid, p_data jsonb, p_actor text, p_actor_name text) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_held boolean := exists (select 1 from public.hr_asset_moves m where m.asset_id = p_id and m.returned_on is null);
  v_status text := p_data ->> 'status';
begin
  -- What someone holds is 'Assigned' until it comes back, and only then.
  if v_held then v_status := 'Assigned'; elsif v_status = 'Assigned' then v_status := 'Available'; end if;
  insert into public.hr_assets (id, name, kind, brand, model, serial, status, bought_on, notes)
  values (v_id, p_data ->> 'name', coalesce(p_data ->> 'kind', ''), coalesce(p_data ->> 'brand', ''), coalesce(p_data ->> 'model', ''),
          coalesce(p_data ->> 'serial', ''), v_status, (p_data ->> 'bought_on')::date, coalesce(p_data ->> 'notes', ''))
  on conflict (id) do update set name = excluded.name, kind = excluded.kind, brand = excluded.brand, model = excluded.model,
    serial = excluded.serial, status = excluded.status, bought_on = excluded.bought_on, notes = excluded.notes;
  perform public.hr_note(p_actor, p_actor_name, 'asset.saved', null, jsonb_build_object('name', p_data ->> 'name'));
  return v_id;
end $$;

-- Gives an asset to someone, or (p_employee null) takes it back.
create or replace function public.hr_move_asset(p_asset uuid, p_employee uuid, p_day date, p_note text, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  a public.hr_assets;
  v_who uuid := p_employee;
begin
  select * into a from public.hr_assets where id = p_asset for update;
  if not found then raise exception 'HR:missing'; end if;
  if p_employee is null then
    update public.hr_asset_moves set returned_on = greatest(p_day, given_on),
           note = case when coalesce(p_note, '') = '' then note else btrim(note || ' · ' || p_note, ' ·') end
     where asset_id = p_asset and returned_on is null returning employee_id into v_who;
    if not found then raise exception 'HR:done'; end if;
    update public.hr_assets set status = 'Available' where id = p_asset;
  else
    if a.status <> 'Available' then raise exception 'HR:asset'; end if;
    insert into public.hr_asset_moves (asset_id, employee_id, given_on, note) values (p_asset, p_employee, p_day, coalesce(p_note, ''));
    update public.hr_assets set status = 'Assigned' where id = p_asset;
  end if;
  perform public.hr_note(p_actor, p_actor_name, case when p_employee is null then 'asset.returned' else 'asset.given' end, v_who,
    jsonb_build_object('name', a.name));
end $$;

-- Adds a notice; with p_id it removes that one.
create or replace function public.hr_set_notice(p_id uuid, p_title text, p_body text, p_until date, p_actor text, p_actor_name text) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if p_id is not null then
    delete from public.hr_notices where id = p_id;
  else
    insert into public.hr_notices (title, body, until) values (p_title, coalesce(p_body, ''), p_until);
  end if;
  perform public.hr_note(p_actor, p_actor_name, case when p_id is null then 'notice.added' else 'notice.removed' end, null,
    jsonb_build_object('title', p_title));
end $$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'hr\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- ------------------------------------------------------ letter templates ----

insert into public.hr_letter_templates (key, lang, title, body, requestable) values
('employment-ar', 'ar', 'شهادة إثبات عمل',
'إلى: {DESTINATION}

تحية طيبة وبعد،

تشهد {COMPANY_NAME} بأن {EMPLOYEE_NAME}، رقم قومي {NATIONAL_ID}، ضمن فريق العمل بالشركة منذ {JOINING_DATE} وحتى تاريخه، بوظيفة {EMPLOYEE_POSITION}.

صدرت هذه الشهادة بناءً على طلب صاحب الشأن لتقديمها إلى الجهة المذكورة، دون أدنى مسؤولية على الشركة تجاه الغير.

وتفضلوا بقبول فائق الاحترام،', true),
('employment-en', 'en', 'Employment Certificate',
'To: {DESTINATION}

This is to confirm that {EMPLOYEE_NAME} (National ID {NATIONAL_ID}) has worked at {COMPANY_NAME} since {JOINING_DATE} and currently holds the position of {EMPLOYEE_POSITION}.

This certificate was issued at the employee''s request, for submission to the party named above, with no liability on the company towards third parties.

Yours faithfully,', true),
('salary-ar', 'ar', 'شهادة بالمرتب',
'إلى: {DESTINATION}

تحية طيبة وبعد،

تشهد {COMPANY_NAME} بأن {EMPLOYEE_NAME}، رقم قومي {NATIONAL_ID}، ضمن فريق العمل بالشركة منذ {JOINING_DATE} بوظيفة {EMPLOYEE_POSITION}، بمرتب أساسي شهري قدره {SALARY} جنيه مصري.

صدرت هذه الشهادة بناءً على طلب صاحب الشأن، دون أدنى مسؤولية على الشركة تجاه الغير.

وتفضلوا بقبول فائق الاحترام،', true),
('salary-en', 'en', 'Salary Certificate',
'To: {DESTINATION}

This is to confirm that {EMPLOYEE_NAME} (National ID {NATIONAL_ID}) has worked at {COMPANY_NAME} since {JOINING_DATE} as {EMPLOYEE_POSITION}, with a basic monthly salary of EGP {SALARY}.

This certificate was issued at the employee''s request, with no liability on the company towards third parties.

Yours faithfully,', true),
('experience-ar', 'ar', 'شهادة خبرة',
'إلى من يهمه الأمر،

تشهد {COMPANY_NAME} بأن {EMPLOYEE_NAME} كان ضمن فريق العمل بالشركة في الفترة من {JOINING_DATE} إلى {LAST_WORKING_DATE}، بوظيفة {EMPLOYEE_POSITION}.

ونتمنى دوام التوفيق في الخطوات القادمة.

وتفضلوا بقبول فائق الاحترام،', false),
('experience-en', 'en', 'Experience Certificate',
'To whom it may concern,

This is to certify that {EMPLOYEE_NAME} worked at {COMPANY_NAME} from {JOINING_DATE} to {LAST_WORKING_DATE} as {EMPLOYEE_POSITION}.

We wish them every success in their next steps.

Yours faithfully,', false),
('welcome-ar', 'ar', 'خطاب ترحيب',
'{EMPLOYEE_NAME}،

يسعدنا انضمامك إلى فريق {COMPANY_NAME} بوظيفة {EMPLOYEE_POSITION} اعتبارًا من {JOINING_DATE}.

سيتابع معك {DIRECT_MANAGER} تفاصيل الأسابيع الأولى، ويمكنك الرجوع إليه في أي استفسار قبل بدء العمل أو بعده.

مع خالص التمنيات بالتوفيق،', false),
('welcome-en', 'en', 'Welcome Letter',
'Dear {EMPLOYEE_NAME},

We are glad to have you at {COMPANY_NAME} as {EMPLOYEE_POSITION}, starting {JOINING_DATE}.

{DIRECT_MANAGER} will walk you through your first weeks. Please reach out to them with any question, before or after you start.

With our best wishes,', false),
('warning-ar', 'ar', 'إنذار كتابي',
'{EMPLOYEE_NAME}، وظيفة {EMPLOYEE_POSITION}

نخطرك بأنه ثبت لدى الشركة ما يلي: {DETAILS}

ويُعد هذا الخطاب إنذارًا كتابيًا. نرجو الالتزام بتعليمات العمل وعدم تكرار ما سبق، وإلا اتخذت الشركة الإجراءات المقررة في لائحتها وفي قانون العمل.

ولك تقديم ردك كتابةً إلى الإدارة.', false),
('warning-en', 'en', 'Written Warning',
'Dear {EMPLOYEE_NAME},

The company has established the following: {DETAILS}

This letter is a formal written warning. Please follow the company''s instructions and make sure this does not happen again; otherwise the company will take the steps set out in its policy and in the Labour Law.

You may submit a written reply to management.', false)
on conflict (key) do nothing;

commit;
