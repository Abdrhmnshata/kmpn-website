/** Creative reporting: the shapes shared by its server code and its pages. */

/** Every number kept per ad per day. All of them can be summed; nothing here is a rate or a reach. */
export const NUMBERS = [
  "spend",
  "impressions",
  "clicks",
  "purchases",
  "value",
  "atc",
  "checkout",
  "lpv",
  "v3s",
  "plays",
  "thruplay",
  "p25",
  "p50",
  "p75",
  "p95",
  "p100",
] as const;
export type Num = (typeof NUMBERS)[number];
export type Totals = Record<Num, number>;
export type DayTotals = Totals & { day: string };

export const zero = (): Totals => Object.fromEntries(NUMBERS.map((k) => [k, 0])) as Totals;

export function addTo(into: Totals, from: Partial<Totals>) {
  for (const k of NUMBERS) into[k] += Number(from[k]) || 0;
  return into;
}

export type Format = "video" | "image" | "catalog";

export type Account = {
  id: string;
  slug: string;
  name: string;
  metaId: string;
  currency: string;
  timezone: string;
  target: number | null;
  floor: number | null;
  active: boolean;
  firstDay: string;
  loadedFrom: string | null;
  syncedTo: string | null;
  lastSyncAt: string | null;
  lastError: string;
  /** The client's row in KC (32 hex digits); a shared report shows them only theirs. */
  customerId: string | null;
};

export type Ad = {
  adId: string;
  name: string;
  campaign: string;
  adset: string;
  objective: string;
  status: string;
  launched: string | null;
  /** '' until the ad's creative has been read from Meta. */
  creativeKey: string;
  format: Format;
  videoId: string | null;
  videoLength: number | null;
  headline: string;
  body: string;
  /** Where the ad sends people; null = not read yet, '' = Meta had none. */
  landing: string | null;
  previewUrl: string | null;
  /** Path in the media store; null = not fetched yet, '' = Meta had none. */
  thumb: string | null;
};

/* -------------------------------------------------------------- days ---- */

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** How many days a range covers, both ends included. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5) + 1;

/** A real calendar day as YYYY-MM-DD ("2026-02-31" is not one). */
export function isDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
}

/** The day it is in the account's own time zone. */
export function todayIn(timezone: string, now = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** The last day that has ended there. */
export const yesterdayIn = (timezone: string, now = new Date()) => addDays(todayIn(timezone, now), -1);

/**
 * The last day held from its start to its end. A sync also brings the hours
 * of the day it runs in, so that day only counts once a later day's sync has
 * read it again.
 */
export function lastFullDay(a: Pick<Account, "syncedTo" | "lastSyncAt" | "timezone">): string | null {
  if (!a.syncedTo) return null;
  const ended = yesterdayIn(a.timezone, a.lastSyncAt ? new Date(a.lastSyncAt) : new Date());
  return a.syncedTo < ended ? a.syncedTo : ended;
}
