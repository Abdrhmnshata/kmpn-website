import "server-only";
import { balanceOf } from "./balance";
import { HrError, listHolidays, listLeaves, listPayroll, listPeople, listTeam } from "./store";
import { thisMonth, today, type Employee, type Holiday, type Leave, type PayrollRow, type Person } from "./types";

/** What the director's HR pages read, straight from Supabase on every visit. */

const ACTIVE = new Set(["Active", "Probation"]);
export const isCurrent = (e: Pick<Person, "status">) => ACTIVE.has(e.status);

export async function hrSnapshot({ payroll: withPayroll = true } = {}) {
  const errors: string[] = [];
  const guard = async <T,>(label: string, fallback: T, run: () => Promise<T>) => {
    try {
      return await run();
    } catch (err) {
      console.error(`[hr] ${label}:`, err instanceof Error ? err.message : err);
      errors.push(label);
      return fallback;
    }
  };
  const [team, leaves, payroll, holidays] = await Promise.all([
    guard("الفريق", [] as Employee[], listTeam),
    guard("الإجازات", [] as Leave[], listLeaves),
    withPayroll ? guard("المرتبات", [] as PayrollRow[], listPayroll) : [],
    guard("الإجازات الرسمية", [] as Holiday[], listHolidays),
  ]);

  const now = today();
  const byId = new Map(team.map((e) => [e.id, e]));
  const employee = (id: string | null) => (id ? (byId.get(id) ?? null) : null);
  const current = team.filter(isCurrent);

  const offToday = leaves.filter(
    (l) => l.status === "Approved" && l.start <= now && l.end >= now,
  );

  return {
    team,
    current,
    leaves,
    payroll,
    errors,
    today: now,
    month: thisMonth(),
    employee,
    holidays,
    usedBy: (e: Employee) => balanceOf(e, leaves, now).used,
    /** Annual leave left this year; null while the start date is missing. */
    balanceOf: (e: Employee) => balanceOf(e, leaves, now).left,
    offToday,
    pending: leaves.filter((l) => l.status === "Pending"),
    birthdays: upcomingBirthdays(current, now, 30),
  };
}

/** Birthdays in the next `days` days (today included), soonest first. */
function upcomingBirthdays(people: Employee[], now: string, days: number) {
  const base = new Date(`${now}T00:00:00Z`);
  const out: { employee: Employee; date: string; inDays: number; age: number | null }[] = [];
  for (const e of people) {
    if (!e.birthday) continue;
    const [y, m, d] = e.birthday.split("-").map(Number);
    let next = new Date(Date.UTC(base.getUTCFullYear(), m - 1, d));
    if (next < base) next = new Date(Date.UTC(base.getUTCFullYear() + 1, m - 1, d));
    const inDays = Math.round((next.getTime() - base.getTime()) / 86400000);
    if (inDays > days) continue;
    out.push({
      employee: e,
      date: next.toISOString().slice(0, 10),
      inDays,
      age: y > 1900 ? next.getUTCFullYear() - y : null,
    });
  }
  return out.sort((a, b) => a.inDays - b.inDays);
}

export type HrSnapshot = Awaited<ReturnType<typeof hrSnapshot>>;

/** Whether the HR tables are there and filled: decides what /admin/hr shows. */
export async function hrStage(): Promise<"setup" | "empty" | "ready"> {
  try {
    return (await listPeople()).length ? "ready" : "empty";
  } catch (err) {
    if (err instanceof HrError && err.reason === "setup") return "setup";
    return "ready"; // The page itself says what could not be read.
  }
}
