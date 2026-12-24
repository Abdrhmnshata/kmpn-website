import { entitlement } from "./leave-law";
import { CASUAL_MAX, type Leave, type Person } from "./types";

/** One person's annual leave for a year; casual leave (عارضة) comes out of it. */
export type Balance = {
  /** The year's days; null when this person has none or the start date is missing. */
  allowance: number | null;
  why: string;
  used: number;
  /** Requested, not answered yet. */
  pending: number;
  /** Not used yet; pending requests are still inside it. */
  left: number | null;
  casualLeft: number;
  sick: number;
};

/** `on`: the day the entitlement is worked out for (today, or a request's first day). */
export function balanceOf(p: Person, leaves: readonly Leave[], on: string): Balance {
  const due = entitlement(p.allowanceSet, p.start, p.birthday, on, p.contract);
  const mine = leaves.filter((l) => l.employeeId === p.id && l.start.slice(0, 4) === on.slice(0, 4));
  const sum = (status: string, ...types: string[]) =>
    mine.filter((l) => l.status === status && types.includes(l.type)).reduce((s, l) => s + l.days, 0);
  const used = sum("Approved", "Annual", "Emergency");
  return {
    allowance: due.days,
    why: due.why,
    used,
    pending: sum("Pending", "Annual", "Emergency"),
    left: due.days === null ? null : due.days - used,
    casualLeft: CASUAL_MAX - sum("Approved", "Emergency") - sum("Pending", "Emergency"),
    sick: sum("Approved", "Sick"),
  };
}
