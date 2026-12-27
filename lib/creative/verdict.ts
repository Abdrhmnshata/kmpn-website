import type { Totals } from "./types";

/**
 * What each creative's numbers say to do, by fixed rules everyone can read
 * (RULES is shown on the page). Shared by the server and the browser.
 */

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

export const rates = (t: Totals) => ({
  roas: ratio(t.value, t.spend),
  cpa: ratio(t.spend, t.purchases),
  ctr: ratio(t.clicks, t.impressions),
  cpm: t.impressions > 0 ? (t.spend / t.impressions) * 1000 : null,
  /** Page views that became orders. */
  cvr: ratio(t.purchases, t.lpv),
  /** Plays of 3 seconds per impression; only for what plays. */
  hook: t.v3s > 0 ? ratio(t.v3s, t.impressions) : null,
  /** Plays to 15 seconds or the end, per 3-second play. */
  hold: t.v3s > 0 ? ratio(t.thruplay, t.v3s) : null,
});
export type Rates = ReturnType<typeof rates>;

/** Change against the period before, as a fraction (0.12 = +12%). */
export const change = (now: number | null, before: number | null) =>
  now === null || before === null || before === 0 ? null : now / before - 1;

export type Verdict = "winner" | "scale" | "tired" | "stop" | "ok" | "early";

/** Judged only after spending what this many orders usually cost on the account. */
const ENOUGH_ORDERS = 3;
/** A winner carries at least this share of the spend. */
const BIG_SHARE = 0.05;
/** A fall in ROAS this large, to under the target, is fatigue. */
const FALL = 0.25;
/** ...against a period that spent at least this much of what this one did: scaling up alone lowers ROAS. */
const COMPARABLE = 0.2;

export type Bar = { target: number; floor: number; enough: number; total: number };

/** The account's own bar for a period; null without a target ROAS or any spend. */
export function barFor(total: Totals, target: number | null, floor: number | null): Bar | null {
  if (!target || total.spend <= 0) return null;
  const cpa = rates(total).cpa;
  return { target, floor: floor ?? target, enough: cpa ? cpa * ENOUGH_ORDERS : total.spend * 0.01, total: total.spend };
}

export function verdictOf(now: Totals, before: Totals | null, bar: Bar): Verdict {
  if (now.spend < bar.enough) return "early";
  const roas = rates(now).roas ?? 0;
  if (roas < bar.floor) return "stop";
  const was = before && before.spend >= Math.max(bar.enough, now.spend * COMPARABLE) ? rates(before).roas : null;
  if (was !== null && roas < bar.target && roas <= was * (1 - FALL)) return "tired";
  if (roas >= bar.target) return now.spend >= bar.total * BIG_SHARE ? "winner" : "scale";
  return "ok";
}

export const VERDICT: Record<Verdict, { label: string; tone: "ok" | "info" | "warn" | "bad" | "off"; rule: string }> = {
  winner: { label: "كسبان", tone: "ok", rule: "عائده وصل الهدف، وشايل 5% أو أكتر من الإنفاق. حافظ عليه واعمل منه نسخ." },
  scale: { label: "زوّد ميزانيته", tone: "info", rule: "عائده وصل الهدف، بس واخد أقل من 5% من الإنفاق." },
  tired: { label: "بيتعب", tone: "warn", rule: "بإنفاق قريب من المدة اللي قبلها، عائده نزل 25% أو أكتر وبقى تحت الهدف. جهّز بديل." },
  stop: { label: "راجعه أو وقّفه", tone: "bad", rule: "صرف كفاية، وعائده تحت الحد الأدنى." },
  ok: { label: "مقبول", tone: "off", rule: "بين الحد الأدنى والهدف." },
  early: { label: "لسه بدري", tone: "off", rule: "لسه ماصرفش تكلفة 3 طلبات، فالحكم عليه بدري." },
};

/* ------------------------------------------------------------ format ---- */

const en = (min: number, max = min) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: min, maximumFractionDigits: max });
const SHORT = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export const fmt = {
  int: (v: number | null) => (v === null ? "—" : en(0).format(v)),
  short: (v: number | null) => (v === null ? "—" : Math.abs(v) >= 10_000 ? SHORT.format(v) : en(0).format(v)),
  // A Latin x keeps "10.24x" in order inside Arabic text (× is neutral and flips).
  roas: (v: number | null) => (v === null ? "—" : `${en(2).format(v)}x`),
  pct: (v: number | null) => (v === null ? "—" : `${en(Math.abs(v) < 0.1 ? 2 : 1).format(v * 100)}%`),
  // From next to nothing, the exact percentage says nothing.
  change: (v: number) => (Math.abs(v) < 0.005 ? "0%" : v >= 10 ? ">999%" : `${v > 0 ? "+" : ""}${en(0).format(v * 100)}%`),
};

const MONEY: Record<string, string> = { EGP: "ج.م", SAR: "ر.س", AED: "د.إ", USD: "$" };
export const moneyUnit = (currency: string) => MONEY[currency] ?? currency;

const DAY = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long", timeZone: "UTC" });
export const fmtDay = (day: string) => DAY.format(new Date(`${day}T12:00:00Z`));
export const fmtSpan = (from: string, to: string) => (from === to ? fmtDay(from) : `${fmtDay(from)} – ${fmtDay(to)}`);
