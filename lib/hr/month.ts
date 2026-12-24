import "server-only";
import { clockTime, isTracked, judge, type HrRequest, type Penalty } from "./attendance";
import { listAttendance, listDetails, listPenalties, listRequests, listRules } from "./more";
import { monthEnd } from "./pay";
import { minutesOf, rulesOn } from "./rules";
import { today, type Holiday, type Leave, type Person } from "./types";

export const nowMinutes = () => minutesOf(clockTime(new Date().toISOString()));

/** A month of days, judged, for the people whose attendance is followed. */
export async function judgeMonth(month: string, people: readonly Person[], leaves: readonly Leave[], holidays: readonly Holiday[], only?: string) {
  const [versions, records, requests, penalties, details] = await Promise.all([
    listRules(),
    listAttendance(`${month}-01`, monthEnd(month), only),
    listRequests(),
    listPenalties(),
    listDetails(),
  ]);
  const now = today();
  const input = { versions, holidays, leaves, records, requests, today: now, nowMinutes: nowMinutes() };
  const rows = people
    .filter((p) => isTracked(p, details.get(p.id)?.clocks))
    .map((p) => {
      const days = judge(p, `${month}-01`, monthEnd(month), input);
      return {
        person: p,
        days,
        here: days.filter((d) => d.record?.inAt || d.state === "home").length,
        late: days.filter((d) => d.due.some((x) => x.area === "late")).length,
        lateMinutes: days.reduce((s, d) => s + d.late, 0),
        absent: days.filter((d) => d.state === "absent").length,
        worked: days.reduce((s, d) => s + d.worked, 0),
        today: days.find((d) => d.day === now) ?? null,
      };
    });
  return { rows, versions, requests, penalties: penalties as Penalty[], details, rules: rulesOn(versions, now) };
}

export type MonthRow = Awaited<ReturnType<typeof judgeMonth>>["rows"][number];

export const overtimeMinutes = (requests: readonly HrRequest[], id: string, month: string) =>
  requests
    .filter((r) => r.employeeId === id && r.kind === "overtime" && r.status === "Approved" && r.day?.startsWith(month))
    .reduce((s, r) => s + Number(r.data.minutes || 0), 0);
