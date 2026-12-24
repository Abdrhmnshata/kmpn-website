import { minutesOf, rulesOn, tierDays, type RulesVersion } from "./rules";
import { leaveOn } from "./team";
import { eachDay, isWeekend, type Holiday, type Leave, type Person } from "./types";

/** Judging days: who came, how late, and what the policy says about it. Nothing here is final until the director approves it. */

export type Attendance = {
  id: string;
  employeeId: string;
  day: string;
  inAt: string | null;
  outAt: string | null;
  source: "self" | "correction" | "director";
  checked: string;
};

export type PenaltyArea = "late" | "early" | "absent" | "missing_out" | "manual";

export type Penalty = {
  id: string;
  employeeId: string;
  day: string;
  area: PenaltyArea;
  minutes: number;
  days: number;
  status: "Approved" | "Waived";
  reason: string;
  decidedBy: string;
};

export type RequestKind = "correction" | "permission" | "overtime" | "expense" | "loan" | "letter";

export type HrRequest = {
  id: string;
  employeeId: string;
  kind: RequestKind;
  day: string | null;
  data: Record<string, unknown>;
  reason: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
  stage: "manager" | "director";
  reply: string;
  created: string;
  decidedAt: string | null;
  decidedBy: string;
};

const CLOCK = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Cairo" });
/** A moment as "HH:MM" in Cairo. */
export const clockTime = (iso: string | null) => (iso ? CLOCK.format(new Date(iso)) : "");

const CAIRO_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" });

export type DayState = "present" | "absent" | "leave" | "home" | "off" | "holiday" | "open" | "none";

export type Day = {
  day: string;
  state: DayState;
  record: Attendance | null;
  leave: Leave | null;
  /** Minutes past the start, after any permission. */
  late: number;
  early: number;
  worked: number;
  /** What the policy would take, before the director decides. */
  due: { area: Exclude<PenaltyArea, "manual">; minutes: number; days: number }[];
};

export type Clocks = "" | "yes" | "no";

/** Whether attendance follows this person: full-time staff, unless set by hand. */
export const isTracked = (p: Pick<Person, "contract">, clocks: Clocks = "") =>
  clocks ? clocks === "yes" : p.contract === "Full-time";

export type JudgeInput = {
  versions: readonly RulesVersion[];
  holidays: readonly Holiday[];
  leaves: readonly Leave[];
  records: readonly Attendance[];
  requests: readonly HrRequest[];
  today: string;
  /** Minutes since midnight now, in Cairo. */
  nowMinutes: number;
};

/** One person's days from `start` to `end`. A day before clocking began, or before they joined, is "none". */
export function judge(p: Person, start: string, end: string, x: JudgeInput): Day[] {
  const off = new Set(x.holidays.map((h) => h.day));
  const records = new Map(x.records.filter((r) => r.employeeId === p.id).map((r) => [r.day, r]));
  return eachDay(start, end).map((day) => {
    const rules = rulesOn(x.versions, day);
    const record = records.get(day) ?? null;
    const leave = leaveOn(x.leaves, p.id, day) ?? null;
    const from = minutesOf(rules.start);
    const to = minutesOf(rules.end);
    const base: Day = { day, state: "none", record, leave, late: 0, early: 0, worked: 0, due: [] };
    if (record?.inAt && record.outAt) base.worked = Math.round((Date.parse(record.outAt) - Date.parse(record.inAt)) / 60000);

    if (day > x.today || (p.start && day < p.start)) return base;
    if (off.has(day)) return { ...base, state: "holiday" };
    if (isWeekend(day)) return { ...base, state: "off" };
    if (leave && leave.type !== "Remote") return { ...base, state: "leave" };
    if (rules.clock.method === "off") return record ? { ...base, state: "present" } : base;

    const over = day < x.today || x.nowMinutes >= to;
    if (!record?.inAt) {
      if (leave) return { ...base, state: "home" };
      if (!over) return { ...base, state: "open" };
      return { ...base, state: "absent", due: rules.absent ? [{ area: "absent", minutes: 0, days: rules.absent }] : [] };
    }

    const allowed = (when: string) =>
      x.requests
        .filter((r) => r.employeeId === p.id && r.kind === "permission" && r.status === "Approved" && r.day === day && r.data.when === when)
        .reduce((s, r) => s + Number(r.data.minutes || 0), 0);
    const late = Math.max(0, minutesOf(clockTime(record.inAt)) - from - allowed("late"));
    // Out after midnight belongs to the day before it: not early.
    const outNextDay = record.outAt && CAIRO_DAY.format(new Date(record.outAt)) > day;
    const early = record.outAt && !outNextDay ? Math.max(0, to - minutesOf(clockTime(record.outAt)) - allowed("early")) : 0;
    const due: Day["due"] = [];
    const lateDays = tierDays(rules.late, late);
    // Before the working day ends, leaving can still be replaced by a later time.
    const earlyDays = over ? tierDays(rules.early, early) : 0;
    if (lateDays) due.push({ area: "late", minutes: late, days: lateDays });
    if (earlyDays) due.push({ area: "early", minutes: early, days: earlyDays });
    if (!record.outAt && day < x.today && rules.missingOut) due.push({ area: "missing_out", minutes: 0, days: rules.missingOut });
    return { ...base, state: leave ? "home" : "present", late, early, due };
  });
}

/** The policy's penalties nobody has decided on yet. */
export const undecided = (personId: string, days: readonly Day[], penalties: readonly Penalty[]) =>
  days.flatMap((d) =>
    d.due
      .filter((x) => !penalties.some((q) => q.employeeId === personId && q.day === d.day && q.area === x.area))
      .map((x) => ({ ...x, day: d.day, record: d.record })),
  );

/** Approved penalty days in a month: lateness and the like up to the cap, absence in full. */
export function penaltyDays(personId: string, month: string, penalties: readonly Penalty[], cap: number) {
  const mine = penalties.filter((p) => p.employeeId === personId && p.status === "Approved" && p.day.startsWith(month));
  const sum = (list: Penalty[]) => list.reduce((s, p) => s + p.days, 0);
  const absent = sum(mine.filter((p) => p.area === "absent"));
  const rest = sum(mine.filter((p) => p.area !== "absent"));
  return { total: absent + Math.min(rest, cap), over: Math.max(0, rest - cap) };
}

/** "3 س 20 د". */
export function spell(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return [h ? `${h} س` : "", m || !h ? `${m} د` : ""].filter(Boolean).join(" ");
}
