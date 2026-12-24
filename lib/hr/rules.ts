/** HR's rules and company details: what hr_settings keeps, and what holds until it says otherwise. */

export const CLOCK_METHODS = ["off", "free", "network", "place"] as const;
export type ClockMethod = (typeof CLOCK_METHODS)[number];

/** From `from` minutes late on: `days` of pay. */
export type Tier = { from: number; days: number };

export const ALERT_METRICS = ["late", "absent", "overtime", "document", "probation"] as const;
export type AlertMetric = (typeof ALERT_METRICS)[number];
export type Alert = { metric: AlertMetric; value: number };

export type Rules = {
  company: { ar: string; en: string; signatory: string; signatoryEn: string; address: string };
  clock: { method: ClockMethod; ips: string[]; lat: number | null; lng: number | null; radius: number };
  /** "HH:MM", Cairo. */
  start: string;
  end: string;
  late: Tier[];
  early: Tier[];
  /** Days of pay for a day not worked with no leave. */
  absent: number;
  missingOut: number;
  /** Most penalty days taken from one month's pay, absence apart (Labour Law 14/2025: 5). */
  cap: number;
  /** Minutes of leaving late or early with permission, a month. */
  permission: number;
  /** Overtime: an hour's pay times this. */
  overtime: number;
  overtimeOff: number;
  tax: "manual" | "auto";
  /** Social insurance, the employee's share; null follows INSURANCE below. */
  insurance: { rate: number | null; min: number | null; max: number | null };
  /** Papers everyone should have on file. */
  papers: string[];
  alerts: Alert[];
};

/**
 * Lateness follows KMPN's Working Policy, as the payroll page always said:
 * over 15 minutes a quarter day, 30 half, an hour one, two hours two.
 * Clocking stays off until the director chooses how it is checked.
 */
export const DEFAULT_RULES: Rules = {
  company: { ar: "", en: "", signatory: "", signatoryEn: "", address: "" },
  clock: { method: "off", ips: [], lat: null, lng: null, radius: 150 },
  start: "09:00",
  end: "17:00",
  late: [
    { from: 16, days: 0.25 },
    { from: 31, days: 0.5 },
    { from: 61, days: 1 },
    { from: 121, days: 2 },
  ],
  early: [],
  absent: 1,
  missingOut: 0,
  cap: 5,
  permission: 240,
  overtime: 1.35,
  overtimeOff: 2,
  tax: "manual",
  insurance: { rate: null, min: null, max: null },
  papers: ["id", "contract"],
  alerts: [
    { metric: "late", value: 3 },
    { metric: "absent", value: 2 },
    { metric: "document", value: 30 },
    { metric: "probation", value: 14 },
  ],
};

export type RulesVersion = { id: number; from: string; rules: Rules };

/** What a stored version lacks comes from the defaults. */
export function withDefaults(data: Partial<Rules>): Rules {
  const d = DEFAULT_RULES;
  return {
    ...d,
    ...data,
    company: { ...d.company, ...data.company },
    clock: { ...d.clock, ...data.clock },
    insurance: { ...d.insurance, ...data.insurance },
  };
}

/** The rules of a day: the newest version already in force then. */
export function rulesOn(versions: readonly RulesVersion[], day: string): Rules {
  let best: RulesVersion | null = null;
  for (const v of versions) if (v.from <= day && (!best || v.id > best.id)) best = v;
  return best?.rules ?? DEFAULT_RULES;
}

/** Minutes since midnight of "HH:MM". */
export const minutesOf = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

export const workMinutes = (r: Pick<Rules, "start" | "end">) => Math.max(60, minutesOf(r.end) - minutesOf(r.start));

/** The days of pay a number of minutes costs. */
export const tierDays = (tiers: readonly Tier[], minutes: number) =>
  tiers.reduce((best, t) => (minutes >= t.from && t.days > best ? t.days : best), 0);

/** Metres between two points. */
export function metres(aLat: number, aLng: number, bLat: number, bLng: number) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * rad) / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
