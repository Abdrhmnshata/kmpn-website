import { eachDay, isWeekend, type Holiday, type Leave, type Person } from "./types";

/** Reading a team's leaves together: who is away when, and who answers what. */

export const isLive = (l: Leave) => l.status === "Pending" || l.status === "Approved";

/** Away from work: working from home is not. */
const isAway = (l: Leave) => isLive(l) && l.type !== "Remote";

/** Someone's approved leave on a day, if any. */
export const leaveOn = (leaves: readonly Leave[], personId: string, day: string) =>
  leaves.find((l) => l.employeeId === personId && l.status === "Approved" && l.start <= day && l.end >= day);

/**
 * The working manager a pending request waits for; null means the director:
 * it was passed on, or there is no manager who can answer.
 */
export function waitsFor(l: Pick<Leave, "stage" | "employeeId">, people: readonly Person[]): Person | null {
  if (l.stage === "director") return null;
  const managerId = people.find((p) => p.id === l.employeeId)?.managerId;
  return people.find((p) => p.id === managerId) ?? null;
}

/** What approving `l` would run into, on working days only. */
export function clashes(l: Leave, leaves: readonly Leave[], people: readonly Person[], holidays: readonly Holiday[]) {
  if (l.type === "Remote") return { others: [], emptyDays: [] };
  const off = new Set(holidays.map((h) => h.day));
  const days = eachDay(l.start, l.end).filter((d) => !isWeekend(d) && !off.has(d));
  const person = people.find((p) => p.id === l.employeeId);
  const mates = people.filter(
    (p) =>
      p.id !== l.employeeId &&
      ((person?.managerId && p.managerId === person.managerId) || (person?.department && p.department === person.department)),
  );
  const awayOn = (id: string, d: string) => leaves.some((x) => x.employeeId === id && isAway(x) && x.start <= d && x.end >= d);

  const others = mates
    .map((p) => ({ person: p, days: days.filter((d) => awayOn(p.id, d)) }))
    .filter((o) => o.days.length);
  const department = mates.filter((p) => person?.department && p.department === person.department);
  const approvedOff = (id: string, d: string) => {
    const x = leaveOn(leaves, id, d);
    return Boolean(x && x.type !== "Remote");
  };
  /** Days everyone else in the department is already approved to be away. */
  const emptyDays = department.length ? days.filter((d) => department.every((p) => approvedOff(p.id, d))) : [];
  return { others, emptyDays };
}
