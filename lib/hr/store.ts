import "server-only";
import { cache } from "react";
import { adminClient } from "@/lib/supabase/admin";
import { entitlement } from "./leave-law";
import { netPay, today, type Employee, type Holiday, type Leave, type PayrollRow, type Person } from "./types";

/**
 * KMPN's HR data in Supabase (supabase/migrations/0003_hr.sql). The tables
 * are closed to every account, so the reads here do not check who is asking:
 * callers do (requireAdmin, or lib/hr/me.ts for the team). Changes go through
 * the database's own functions, which check again and write hr_log.
 */

/** PostgREST and Postgres for "no such table / function": the migration has not been run. */
const MISSING = new Set(["PGRST205", "PGRST202", "42P01", "42883", "42703"]);

export class HrError extends Error {
  constructor(
    /** The <reason> of a database error 'HR:<reason>', or "setup" / "email" / "failed". */
    readonly reason: string,
    message = reason,
  ) {
    super(message);
  }
}

export function fail(error: { code?: string; message: string }): never {
  const reason = error.message.match(/HR:(\w+)/)?.[1];
  if (reason) throw new HrError(reason);
  if (MISSING.has(error.code ?? "")) throw new HrError("setup", error.message);
  if (error.message.includes("hr_assets_serial_idx")) throw new HrError("serial", "duplicate serial");
  if (error.message.includes("hr_employees_email_idx")) throw new HrError("email", "duplicate email");
  throw new HrError("failed", `${error.code ?? ""} ${error.message}`);
}

export function client() {
  const supabase = adminClient();
  if (!supabase) throw new HrError("setup", "SUPABASE_SERVICE_ROLE_KEY is not set");
  return supabase;
}

/** Tables whose key is not `id`. */
const KEY: Record<string, string> = { hr_holidays: "day", hr_private: "employee_id", hr_details: "employee_id", hr_months: "month" };

/** PostgREST hands out at most 1000 rows at a time. */
export async function rows<T>(table: string, columns: string, order: string, ascending = true): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client()
      .from(table)
      .select(columns)
      .order(order, { ascending })
      .order(KEY[table] ?? "id")
      .range(from, from + 999);
    if (error) fail(error);
    out.push(...(data as T[]));
    if (data.length < 1000) return out;
  }
}

/* --------------------------------------------------------------- read ---- */

type EmployeeRow = {
  id: string;
  name: string;
  position: string;
  department: string;
  status: string;
  start_date: string | null;
  birthday: string | null;
  phone: string;
  email: string;
  contract: string;
  leave_set: number | null;
  manager_id: string | null;
  accountant: boolean;
};

const PERSON = "id, name, position, department, status, start_date, birthday, phone, email, contract, leave_set, manager_id, accountant";

/** Everyone, without pay: what the team's own pages read. */
export const listPeople = cache(async (): Promise<Person[]> => {
  const now = today();
  return (await rows<EmployeeRow>("hr_employees", PERSON, "name")).map((r) => {
    const leave = entitlement(r.leave_set, r.start_date, r.birthday, now, r.contract);
    return {
      id: r.id,
      name: r.name,
      position: r.position,
      department: r.department,
      status: r.status,
      start: r.start_date,
      birthday: r.birthday,
      phone: r.phone,
      email: r.email,
      contract: r.contract,
      managerId: r.manager_id,
      accountant: r.accountant,
      allowance: leave.days,
      allowanceWhy: leave.why,
      getsLeave: leave.gets,
      allowanceSet: r.leave_set,
    };
  });
});

/** Everyone with pay, highest first: the director only. */
export async function listTeam(): Promise<Employee[]> {
  const [people, pay] = await Promise.all([
    listPeople(),
    rows<{ employee_id: string; salary: number; bank: string; notes: string }>(
      "hr_private",
      "employee_id, salary, bank, notes",
      "salary",
      false,
    ),
  ]);
  const byId = new Map(pay.map((p) => [p.employee_id, p]));
  return people
    .map((p) => {
      const row = byId.get(p.id);
      return { ...p, salary: row?.salary ?? 0, bank: row?.bank ?? "", notes: row?.notes ?? "" };
    })
    .sort((a, b) => b.salary - a.salary);
}

export const listLeaves = cache(async (): Promise<Leave[]> => {
  type Row = Omit<Leave, "employeeId" | "start" | "end" | "created" | "decidedAt" | "decidedBy"> & {
    employee_id: string;
    start_date: string;
    end_date: string;
    created_at: string;
    decided_at: string | null;
    decided_by: string;
  };
  const list = await rows<Row>(
    "hr_leaves",
    "id, employee_id, type, start_date, end_date, days, status, stage, reason, reply, created_at, decided_at, decided_by",
    "created_at",
    false,
  );
  return list.map((r) => ({
    id: r.id,
    employeeId: r.employee_id,
    type: r.type,
    start: r.start_date,
    end: r.end_date,
    days: r.days,
    status: r.status,
    stage: r.stage,
    reason: r.reason,
    reply: r.reply,
    created: r.created_at,
    decidedAt: r.decided_at,
    decidedBy: r.decided_by,
  }));
});

type PayrollDb = Omit<PayrollRow, "employeeId" | "penaltyDays" | "unpaidDays" | "net"> & {
  employee_id: string;
  penalty_days: number;
  unpaid_days?: number;
};

const payrollRow = ({ employee_id, penalty_days, unpaid_days, ...r }: PayrollDb): PayrollRow => {
  // The last four came with 0004_hr_phases.sql; before it they are not there.
  const row = {
    ...r,
    employeeId: employee_id,
    penaltyDays: penalty_days,
    unpaidDays: unpaid_days ?? 0,
    insurance: r.insurance ?? 0,
    tax: r.tax ?? 0,
    items: r.items ?? [],
  };
  return { ...row, net: netPay(row) };
};

export const listPayroll = async (): Promise<PayrollRow[]> =>
  (await rows<PayrollDb>("hr_payroll", "*", "month", false)).map(payrollRow);

/** One person's own months, and nobody else's pay read. */
export async function payrollOf(employeeId: string): Promise<PayrollRow[]> {
  const { data, error } = await client().from("hr_payroll").select("*").eq("employee_id", employeeId).order("month", { ascending: false });
  if (error) fail(error);
  return (data as PayrollDb[]).map(payrollRow);
}

export const listHolidays = cache(() => rows<Holiday>("hr_holidays", "day, name", "day"));

export type LogEntry = {
  id: number;
  at: string;
  actor_name: string;
  action: string;
  employee_id: string | null;
  leave_id: string | null;
  details: Record<string, unknown>;
};

const LOG = "id, at, actor_name, action, employee_id, leave_id, details";

/** The latest changes, newest first: the director only. */
export async function listLog(limit = 100): Promise<LogEntry[]> {
  const { data, error } = await client().from("hr_log").select(LOG).order("id", { ascending: false }).limit(limit);
  if (error) fail(error);
  return data as LogEntry[];
}

/** One request's story, oldest first. */
export async function leaveLog(leaveId: string): Promise<LogEntry[]> {
  const { data, error } = await client().from("hr_log").select(LOG).eq("leave_id", leaveId).order("id");
  if (error) fail(error);
  return data as LogEntry[];
}

/* -------------------------------------------------------------- write ---- */

/** Who is making the change, as hr_log keeps it. */
export type Actor = { email: string; name: string };

export async function call<T>(fn: string, args: Record<string, unknown>, by: Actor): Promise<T> {
  const { data, error } = await client().rpc(fn, { ...args, p_actor: by.email, p_actor_name: by.name });
  if (error) fail(error);
  return data as T;
}

export type EmployeeInput = Pick<
  Employee,
  "name" | "position" | "department" | "status" | "start" | "birthday" | "phone" | "email" | "salary" | "bank" | "contract" | "notes" | "managerId" | "accountant"
> & {
  /** Annual leave set by hand; null leaves it to the law. */
  allowance: number | null;
};

export const saveEmployeeRow = (id: string | null, e: EmployeeInput, by: Actor) => {
  const { start, allowance, managerId, ...rest } = e;
  return call<string>(
    "hr_save_employee",
    { p_id: id, p_data: { ...rest, start_date: start, leave_set: allowance, manager_id: managerId } },
    by,
  );
};

export const requestLeave = (
  l: { employeeId: string; type: string; start: string; end: string; reason: string; allowance: number | null },
  by: Actor,
  director?: { approve: boolean },
) =>
  call<string>(
    "hr_request_leave",
    {
      p_employee: l.employeeId,
      p_type: l.type,
      p_start: l.start,
      p_end: l.end,
      p_reason: l.reason,
      p_allowance: l.allowance,
      p_director: Boolean(director),
      p_approve: director?.approve ?? false,
    },
    by,
  );

/** `as`: the manager's own employee id, or "director". */
type As = string | "director";
const asArgs = (as: As) => ({ p_actor_employee: as === "director" ? null : as, p_director: as === "director" });

export const decideLeave = (id: string, approve: boolean, reply: string, by: Actor, as: As) =>
  call<"leave.approved" | "leave.rejected" | "leave.forwarded">(
    "hr_decide_leave",
    { p_leave: id, p_approve: approve, p_reply: reply, ...asArgs(as) },
    by,
  );

export const cancelLeave = (id: string, by: Actor, as: As) =>
  call<null>("hr_cancel_leave", { p_leave: id, ...asArgs(as) }, by);

export const prepareMonthRows = (month: string, by: Actor) => call<number>("hr_prepare_month", { p_month: month }, by);

export const savePayroll = (
  id: string,
  { penaltyDays, unpaidDays, ...r }: Pick<PayrollRow, "bonus" | "overtime" | "penaltyDays" | "deductions" | "transfer" | "final" | "notes"> &
    Partial<Pick<PayrollRow, "unpaidDays" | "insurance" | "tax">>,
  by: Actor,
) => call<null>("hr_save_payroll", { p_id: id, p_data: { ...r, penalty_days: penaltyDays, unpaid_days: unpaidDays } }, by);

export const markMonthRows = (month: string, transfer: string, by: Actor) =>
  call<number>("hr_mark_month", { p_month: month, p_transfer: transfer }, by);

export const importHr = (data: unknown, by: Actor) =>
  call<{ people: number; leaves: number; payroll: number }>("hr_import", { p_data: data }, by);

/** `name` null removes it. Returns how many requests were counted again. */
export const setHoliday = (day: string, name: string | null, by: Actor) =>
  call<number>("hr_set_holiday", { p_day: day, p_name: name }, by);
