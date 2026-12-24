/** KMPN's HR: the words, shapes and sums shared by the server and the forms. */

export const DEPARTMENTS = [
  "Management",
  "Account Management",
  "Performance",
  "Content",
  "Design",
  "Video",
  "Shopify",
  "Accounting",
] as const;
export const EMPLOYEE_STATUSES = ["Active", "Probation", "On hold", "Left"] as const;
/** Employment type (the "Contract" select): the only three KMPN distinguishes. */
export const CONTRACTS = ["Full-time", "Part-time", "Contract"] as const;
export const LEAVE_TYPES = ["Annual", "Sick", "Unpaid", "Emergency", "Remote"] as const;
export const LEAVE_STATUSES = ["Pending", "Approved", "Rejected", "Cancelled"] as const;
export const TRANSFERS = ["Not started", "Submitted to bank", "Done"] as const;

export type LeaveType = (typeof LEAVE_TYPES)[number];
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];
export type Transfer = (typeof TRANSFERS)[number];

export type Employee = {
  id: string;
  name: string;
  position: string;
  department: string;
  status: string;
  start: string | null;
  birthday: string | null;
  phone: string;
  email: string;
  salary: number;
  bank: string;
  /** This year's annual leave per Labour Law art. 124 (lib/hr/leave-law.ts); null without a start date. */
  allowance: number | null;
  /** How `allowance` was worked out, in Arabic. */
  allowanceWhy: string;
  /** False for people with no annual leave (not full-time). */
  getsLeave: boolean;
  /** Annual leave set by hand; null = follow the law. */
  allowanceSet: number | null;
  contract: string;
  notes: string;
  /** Who answers this person's requests; null = the director. */
  managerId: string | null;
  /** May open the payroll page. */
  accountant: boolean;
};

export type Leave = {
  id: string;
  employeeId: string;
  type: LeaveType;
  start: string;
  end: string;
  days: number;
  status: LeaveStatus;
  /** Whose answer a pending request waits for. */
  stage: "manager" | "director";
  reason: string;
  reply: string;
  created: string;
  decidedAt: string | null;
  decidedBy: string;
};

/** What the team and its managers may see of a person: never pay, bank or the director's notes. */
export type Person = Omit<Employee, "salary" | "bank" | "notes">;

export type Holiday = { day: string; name: string };

/** One named line of a month's pay; the amount carries its sign. */
export type PayLine = {
  label: string;
  kind: "bonus" | "allowance" | "deduction" | "expense" | "loan";
  amount: number;
  /** The loan an installment belongs to. */
  loan?: string;
};

export type PayrollRow = {
  id: string;
  employeeId: string;
  month: string;
  base: number;
  bonus: number;
  overtime: number;
  penaltyDays: number;
  deductions: number;
  unpaidDays: number;
  insurance: number;
  tax: number;
  items: PayLine[];
  net: number;
  final: boolean;
  transfer: Transfer;
  notes: string;
};

type NetInput = Pick<PayrollRow, "base" | "bonus" | "overtime" | "penaltyDays" | "deductions"> &
  Partial<Pick<PayrollRow, "unpaidDays" | "insurance" | "tax" | "items">>;

/**
 * Net pay: base + bonus + overtime + the named lines − a day's pay (base ÷ 30)
 * per penalty or unpaid day − deductions − insurance − tax.
 */
export const netPay = (r: NetInput) =>
  Math.round(
    r.base +
      r.bonus +
      r.overtime +
      (r.items ?? []).reduce((s, l) => s + l.amount, 0) -
      (r.base / 30) * (r.penaltyDays + (r.unpaidDays ?? 0)) -
      r.deductions -
      (r.insurance ?? 0) -
      (r.tax ?? 0),
  );

/** Casual leave (عارضة) a year, out of the annual (Labour Law 14/2025, art. 128). */
export const CASUAL_MAX = 7;

/** Today in Cairo, "YYYY-MM-DD". */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());

/** This month in Cairo, "YYYY-MM". */
export const thisMonth = () => today().slice(0, 7);

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Every day from `start` to `end`, both included (at most a year). */
export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  if (!start || !end) return out;
  for (let d = start; d <= end && out.length < 367; d = addDays(d, 1)) out.push(d);
  return out;
}

/** KMPN works Sunday to Thursday (Saturday is the management day). */
export const isWeekend = (day: string) => [5, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());

/** Working days, both ends included; hr_days in the database counts the same way. */
export function workingDays(start: string, end: string, holidays: readonly Holiday[] = []): number {
  const off = new Set(holidays.map((h) => h.day));
  return eachDay(start, end).filter((d) => !isWeekend(d) && !off.has(d)).length;
}
