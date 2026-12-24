import { isTracked, penaltyDays, type Clocks, type HrRequest, type Penalty } from "./attendance";
import { rulesOn, workMinutes, type RulesVersion } from "./rules";
import { insuranceOf, monthlyTax } from "./tax";
import { addDays, isWeekend, workingDays, type Employee, type Holiday, type Leave, type PayLine, type PayrollRow } from "./types";

/** Working out a month's pay from what is on record. */

export type PayItem = {
  id: string;
  employeeId: string;
  kind: "bonus" | "allowance" | "deduction" | "expense";
  label: string;
  amount: number;
  month: string;
  monthly: boolean;
  until: string | null;
};

export type Loan = {
  id: string;
  employeeId: string;
  amount: number;
  installments: number;
  startMonth: string;
  status: "Active" | "Closed";
  note: string;
};

export const monthEnd = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

export const itemsIn = (items: readonly PayItem[], employeeId: string, month: string) =>
  items.filter(
    (i) =>
      i.employeeId === employeeId &&
      (i.monthly ? i.month <= month && (!i.until || i.until >= month) : i.month === month),
  );

/** What has been taken from pay for a loan, leaving out `except`'s month. */
export const loanPaid = (loan: Loan, payroll: readonly PayrollRow[], except = "") =>
  payroll
    .filter((r) => r.employeeId === loan.employeeId && r.month !== except)
    .flatMap((r) => r.items)
    .filter((l) => l.loan === loan.id)
    .reduce((s, l) => s - l.amount, 0);

const cents = (n: number) => Math.round(n * 100) / 100;

/** This month's installment, the last one taking what is left. */
export function installment(loan: Loan, month: string, payroll: readonly PayrollRow[]) {
  if (loan.status !== "Active" || month < loan.startMonth) return 0;
  const left = cents(loan.amount - loanPaid(loan, payroll, month));
  const each = Math.ceil(loan.amount / loan.installments);
  return Math.max(0, Math.min(each, left));
}

/** Approved unpaid leave days inside a month. */
export const unpaidDays = (leaves: readonly Leave[], employeeId: string, month: string, holidays: readonly Holiday[]) => {
  const first = `${month}-01`;
  const last = monthEnd(month);
  return leaves
    .filter((l) => l.employeeId === employeeId && l.status === "Approved" && l.type === "Unpaid" && l.start <= last && l.end >= first)
    .reduce((s, l) => s + workingDays(l.start > first ? l.start : first, l.end < last ? l.end : last, holidays), 0);
};

/** Pay for approved overtime: an hour's pay times the rate, the higher one on days off. */
export function overtimePay(
  base: number,
  employeeId: string,
  month: string,
  requests: readonly HrRequest[],
  versions: readonly RulesVersion[],
  holidays: readonly Holiday[],
) {
  const off = new Set(holidays.map((h) => h.day));
  return cents(
    requests
      .filter((r) => r.employeeId === employeeId && r.kind === "overtime" && r.status === "Approved" && r.day?.startsWith(month))
      .reduce((sum, r) => {
        const rules = rulesOn(versions, r.day!);
        const hour = base / 30 / (workMinutes(rules) / 60);
        const rate = isWeekend(r.day!) || off.has(r.day!) ? rules.overtimeOff : rules.overtime;
        return sum + (Number(r.data.minutes || 0) / 60) * hour * rate;
      }, 0),
  );
}

export type FillInput = {
  month: string;
  rows: readonly PayrollRow[];
  payroll: readonly PayrollRow[];
  team: readonly Employee[];
  clocks: (employeeId: string) => Clocks;
  insuredWage: (employeeId: string) => number | null;
  items: readonly PayItem[];
  loans: readonly Loan[];
  leaves: readonly Leave[];
  holidays: readonly Holiday[];
  penalties: readonly Penalty[];
  requests: readonly HrRequest[];
  versions: readonly RulesVersion[];
};

/**
 * What each open line of a month should hold. Penalties and overtime typed by
 * hand stay unless attendance or a request says something about that person;
 * tax and insurance stay unless the automatic calculation is on.
 */
export function fillMonth(x: FillInput) {
  const rules = rulesOn(x.versions, monthEnd(x.month));
  return x.rows
    .filter((r) => !r.final)
    .map((r) => {
      const lines: PayLine[] = [
        ...itemsIn(x.items, r.employeeId, x.month).map((i) => ({
          label: i.label,
          kind: i.kind,
          amount: i.kind === "deduction" ? -i.amount : i.amount,
        })),
        ...x.loans
          .filter((l) => l.employeeId === r.employeeId)
          .map((l) => ({ label: "قسط سلفة", kind: "loan" as const, amount: -installment(l, x.month, x.payroll), loan: l.id }))
          .filter((l) => l.amount),
      ];
      const judged = x.penalties.some((p) => p.employeeId === r.employeeId && p.day.startsWith(x.month));
      const person = x.team.find((e) => e.id === r.employeeId);
      const tracked = rules.clock.method !== "off" && Boolean(person && isTracked(person, x.clocks(person.id)));
      const asked = x.requests.some(
        (q) => q.employeeId === r.employeeId && q.kind === "overtime" && q.status === "Approved" && q.day?.startsWith(x.month),
      );
      const out: {
        id: string;
        items: PayLine[];
        unpaid_days: number;
        penalty_days?: number;
        overtime?: number;
        insurance?: number;
        tax?: number;
      } = { id: r.id, items: lines, unpaid_days: unpaidDays(x.leaves, r.employeeId, x.month, x.holidays) };
      if (judged || tracked) out.penalty_days = penaltyDays(r.employeeId, x.month, x.penalties, rules.cap).total;
      if (asked) out.overtime = overtimePay(r.base, r.employeeId, x.month, x.requests, x.versions, x.holidays);
      if (rules.tax === "auto") {
        const insurance = insuranceOf(x.month, x.insuredWage(r.employeeId), rules.insurance);
        // Money paid back (expenses, loans) is not income.
        const extra = lines.filter((l) => l.kind === "bonus" || l.kind === "allowance").reduce((s, l) => s + l.amount, 0);
        const missed = (r.base / 30) * ((out.penalty_days ?? r.penaltyDays) + out.unpaid_days);
        out.insurance = insurance;
        out.tax = monthlyTax(r.base + r.bonus + (out.overtime ?? r.overtime) + extra - missed - insurance);
      }
      return out;
    });
}

/** The months between two, both included, three years at most. */
export function eachMonth(from: string, to: string) {
  const out: string[] = [];
  for (let m = from; m <= to && out.length < 36; m = addDays(monthEnd(m), 1).slice(0, 7)) out.push(m);
  return out;
}
