import { addDays, addTo, zero, type DayTotals, type Format, type Totals } from "./types";
import type { Verdict } from "./verdict";

/**
 * The ready-made creative reports: which ads each one counts, how it groups
 * them, scores them and orders them. Only rules here, no words and no screen
 * (components/creative/explore). Runs in the browser over the period the page
 * already loaded, so changing a filter asks the server for nothing.
 */

/* --------------------------------------------------------------- ads ---- */

export const TAGS = ["product", "angle", "visual"] as const;
export type Tag = (typeof TAGS)[number];

/** One ad over the period, with what the reports filter and group on. */
export type ExploreAd = {
  id: string;
  name: string;
  campaign: string;
  adset: string;
  /** Meta's effective_status; '' when Meta no longer hands the ad out. */
  status: string;
  /** The creative it shows, as in Report.creatives. */
  creative: string;
  creativeName: string;
  /** Whether any ad of that creative is on, and its verdict: true of the creative, whatever the filter. */
  live: boolean;
  verdict: Verdict | null;
  format: Format;
  /** Its video's length in seconds. */
  length: number | null;
  launched: string | null;
  headline: string;
  body: string;
  /** Where it sends people, without the query; '' when it is not known. */
  landing: string;
  tags: Partial<Record<Tag, string>>;
  /** What its text may break of Meta's rules. */
  claims: string[];
  now: Totals;
  before: Totals | null;
};

export const SCORE_KEYS = ["hook", "watch", "click", "sell"] as const;
export type Score = (typeof SCORE_KEYS)[number];
export type Scores = Partial<Record<Score, number>>;
export type Row = {
  key: string;
  name: string;
  ads: ExploreAd[];
  /** The ad that spent the most speaks for the row. */
  top: ExploreAd;
  /** The creatives in it, biggest spend first. */
  creatives: string[];
  now: Totals;
  before: Totals | null;
  live: boolean;
  launched: string | null;
  claims: string[];
  scores: Scores;
};
/** The totals that shares are taken of: every ad the filters let through. */
export type Scope = { now: Totals; before: Totals | null };

/* ----------------------------------------------------------- metrics ---- */

const per = (a: number, b: number) => (b > 0 ? a / b : null);
/** A rate over 3-second plays: none for what does not play. */
const played = (t: Totals, v: number) => (t.v3s > 0 ? v / t.v3s : null);

type Kind = "money" | "int" | "roas" | "pct" | "score";
type Calc = (t: Totals, whole: Totals | null, scores: Scores | null) => number | null;
/** `better`: which way is good; 0 for neither, which gets no colour. Rates come from the summed numbers, never from averages. */
const metric = (kind: Kind, better: 1 | -1 | 0, calc: Calc) => ({ kind, better, calc });

export const METRICS = {
  spend: metric("money", 0, (t) => t.spend),
  value: metric("money", 1, (t) => t.value),
  purchases: metric("int", 1, (t) => t.purchases),
  roas: metric("roas", 1, (t) => per(t.value, t.spend)),
  cpa: metric("money", -1, (t) => per(t.spend, t.purchases)),
  aov: metric("money", 1, (t) => per(t.value, t.purchases)),
  impressions: metric("int", 0, (t) => t.impressions),
  cpm: metric("money", -1, (t) => (t.impressions > 0 ? (t.spend / t.impressions) * 1000 : null)),
  clicks: metric("int", 1, (t) => t.clicks),
  ctr: metric("pct", 1, (t) => per(t.clicks, t.impressions)),
  cpc: metric("money", -1, (t) => per(t.spend, t.clicks)),
  lpv: metric("int", 1, (t) => t.lpv),
  lpvRate: metric("pct", 1, (t) => per(t.lpv, t.clicks)),
  atc: metric("int", 1, (t) => t.atc),
  atcCost: metric("money", -1, (t) => per(t.spend, t.atc)),
  checkout: metric("int", 1, (t) => t.checkout),
  clickToOrder: metric("pct", 1, (t) => per(t.purchases, t.clicks)),
  cartToOrder: metric("pct", 1, (t) => per(t.purchases, t.atc)),
  hook: metric("pct", 1, (t) => (t.v3s > 0 ? per(t.v3s, t.impressions) : null)),
  hold: metric("pct", 1, (t) => played(t, t.thruplay)),
  finish: metric("pct", 1, (t) => played(t, t.p100)),
  spendShare: metric("pct", 0, (t, whole) => (whole ? per(t.spend, whole.spend) : null)),
  valueShare: metric("pct", 1, (t, whole) => (whole ? per(t.value, whole.value) : null)),
  hookScore: metric("score", 1, (_t, _w, s) => s?.hook ?? null),
  watchScore: metric("score", 1, (_t, _w, s) => s?.watch ?? null),
  clickScore: metric("score", 1, (_t, _w, s) => s?.click ?? null),
  sellScore: metric("score", 1, (_t, _w, s) => s?.sell ?? null),
};
export type Metric = keyof typeof METRICS;
export const METRIC_KEYS = Object.keys(METRICS) as Metric[];

export const valueOf = (r: Row, m: Metric, scope: Scope) => METRICS[m].calc(r.now, scope.now, r.scores);
/** Scores are not kept for the period before: they only compare rows with each other. */
export const valueBefore = (r: Row, m: Metric, scope: Scope) => (r.before ? METRICS[m].calc(r.before, scope.before, null) : null);

/* ------------------------------------------------------------ scores ---- */

/** Each score averages where the row stands in these, among the rows in view. */
const SCORES: Record<Score, Metric[]> = {
  hook: ["hook"],
  watch: ["hold", "finish"],
  click: ["ctr"],
  sell: ["clickToOrder", "roas"],
};
/** From here a score earns a badge. */
const TOP_SCORE = 80;

export const scoreTone = (v: number) => (v >= 70 ? "good" : v >= 40 ? "ok" : "bad");

/** 1–100, against the rows that spent at least `least`. A measure fewer than 3 of them have says nothing. */
function score(rows: Row[], least: number, scope: Scope) {
  const judged = rows.filter((r) => r.now.spend >= least);
  for (const name of SCORE_KEYS) {
    const ranks = new Map<Row, number[]>();
    for (const m of SCORES[name]) {
      const values = judged.flatMap((r) => {
        const v = valueOf(r, m, scope);
        return v === null ? [] : [{ r, v }];
      });
      if (values.length < 3) continue;
      for (const { r, v } of values) {
        const under = values.filter((o) => o.v < v).length;
        const same = values.filter((o) => o.v === v).length;
        ranks.set(r, [...(ranks.get(r) ?? []), (under + same / 2) / values.length]);
      }
    }
    for (const [r, list] of ranks) {
      const mean = list.reduce((a, b) => a + b, 0) / list.length;
      r.scores[name] = Math.max(1, Math.min(100, Math.round(mean * 100)));
    }
  }
}

/** Where a value stands among the column's: 1 is always the good end. Null with fewer than 3, or for what has no good end. */
export function standings(rows: Row[], m: Metric, scope: Scope): (v: number | null) => number | null {
  const { better } = METRICS[m];
  const all = rows.map((r) => valueOf(r, m, scope)).filter((v) => v !== null);
  if (!better || all.length < 3) return () => null;
  return (v) => {
    if (v === null) return null;
    const at = all.filter((o) => o < v).length / (all.length - 1);
    return better > 0 ? at : 1 - at;
  };
}

/* ------------------------------------------------- groups and filters ---- */

const LENGTHS = ["0-15", "15-30", "30-60", "60+"] as const;
const lengthOf = (a: ExploreAd) =>
  a.format !== "video" ? "none" : a.length === null ? "unknown" : LENGTHS[a.length < 15 ? 0 : a.length < 30 ? 1 : a.length < 60 ? 2 : 3];

/** What rows can be made of. '' as a key is «not known». */
export const GROUPS = {
  creative: (a: ExploreAd) => a.creative,
  ad: (a: ExploreAd) => a.id,
  body: (a: ExploreAd) => a.body,
  headline: (a: ExploreAd) => a.headline,
  landing: (a: ExploreAd) => a.landing,
  format: (a: ExploreAd) => a.format as string,
  length: lengthOf,
  status: (a: ExploreAd) => a.status,
  product: (a: ExploreAd) => a.tags.product ?? "",
  angle: (a: ExploreAd) => a.tags.angle ?? "",
  visual: (a: ExploreAd) => a.tags.visual ?? "",
};
export type Group = keyof typeof GROUPS;
export const isTag = (g: string): g is Tag => (TAGS as readonly string[]).includes(g);

/** Fields of an ad that a filter picks a value of. */
const PICKED = {
  format: GROUPS.format,
  status: GROUPS.status,
  verdict: (a: ExploreAd) => a.verdict ?? "",
  product: GROUPS.product,
  angle: GROUPS.angle,
  visual: GROUPS.visual,
};
export type Picked = keyof typeof PICKED;
export type Filter =
  | { on: "pick"; field: Picked; not: boolean; value: string }
  | { on: "name"; value: string }
  | { on: "launch"; op: "from" | "before"; value: string }
  /** The creative is on now, all its ads counted. */
  | { on: "live" }
  | { on: "metric"; metric: Metric; op: Op; value: number };
export type Op = ">" | "<" | "≥" | "≤";
export const OPS: Record<Op, (a: number, b: number) => boolean> = {
  ">": (a, b) => a > b,
  "<": (a, b) => a < b,
  "≥": (a, b) => a >= b,
  "≤": (a, b) => a <= b,
};

/** The values a field has in this period. */
export const valuesOf = (ads: ExploreAd[], field: Picked) => [...new Set(ads.map(PICKED[field]))].sort();

function passes(a: ExploreAd, f: Filter): boolean {
  switch (f.on) {
    case "pick":
      return (PICKED[f.field](a) === f.value) !== f.not;
    case "name":
      return `${a.creativeName} ${a.name}`.toLowerCase().includes(f.value.toLowerCase());
    case "launch":
      return a.launched !== null && (f.op === "from" ? a.launched >= f.value : a.launched < f.value);
    case "live":
      return a.live;
    case "metric":
      return true;
  }
}

const total = (ads: ExploreAd[]): Scope => {
  const now = zero();
  let before: Totals | null = null;
  for (const a of ads) {
    addTo(now, a.now);
    if (a.before) before = addTo(before ?? zero(), a.before);
  }
  return { now, before };
};

/** Rows of what spent in the period; an ad that only ran before it counts in `before` alone. */
function group(ads: ExploreAd[], by: Group): Row[] {
  const groups = new Map<string, ExploreAd[]>();
  for (const a of ads) {
    const key = GROUPS[by](a);
    const list = groups.get(key);
    if (list) list.push(a);
    else groups.set(key, [a]);
  }
  const rows: Row[] = [];
  for (const [key, list] of groups) {
    const { now, before } = total(list);
    if (now.spend <= 0) continue;
    const bySpend = [...list].sort((a, b) => b.now.spend - a.now.spend);
    const top = bySpend[0];
    const running = bySpend.filter((a) => a.now.spend > 0);
    rows.push({
      key,
      name: by === "creative" ? top.creativeName : by === "ad" ? top.name : key,
      ads: running,
      top,
      creatives: [...new Set(running.map((a) => a.creative))],
      now,
      before,
      live: list.some((a) => a.status === "ACTIVE"),
      launched: list.map((a) => a.launched).filter((d) => d !== null).sort()[0] ?? null,
      claims: [...new Set(running.flatMap((a) => a.claims))],
      scores: {},
    });
  }
  return rows;
}

/* ------------------------------------------------------------ orders ---- */

export type SortKey = Metric | "name" | "launched";
export type Sort = { key: SortKey; up: boolean };
/** The orders in the menu; a click on a column of the table gives any other. */
export const SORTS: Sort[] = [
  { key: "spend", up: false },
  { key: "launched", up: false },
  { key: "launched", up: true },
  { key: "purchases", up: false },
  { key: "roas", up: false },
  { key: "cpa", up: true },
  { key: "ctr", up: false },
  { key: "hook", up: false },
];

/** What a row has no value of goes last, whichever way the order runs. */
function byKey(sort: Sort, scope: Scope) {
  const of = (r: Row) => (sort.key === "name" ? r.name : sort.key === "launched" ? r.launched : valueOf(r, sort.key, scope));
  return (a: Row, b: Row) => {
    const [x, y] = [of(a), of(b)];
    if (x === null || y === null) return x === y ? b.now.spend - a.now.spend : x === null ? 1 : -1;
    const by = typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y);
    return (sort.up ? by : -by) || b.now.spend - a.now.spend;
  };
}

/* ----------------------------------------------------------- reports ---- */

export type View = "cards" | "bars" | "trend";
type Need = "landing" | "before" | "video";
export type Preset = {
  id: string;
  section: "reports" | "compare" | "trends";
  /** Its own screen; the rest share one. */
  screen?: "launches" | "board";
  group?: Group;
  filters?: Filter[];
  /** On the cards and charts, in this order; then those only in the table. */
  metrics?: Metric[];
  more?: Metric[];
  sort?: SortKey;
  view?: View;
  compare?: boolean;
  /** Data it says nothing without. */
  need?: Need;
};
const only = (field: Picked, value: string): Filter => ({ on: "pick", field, not: false, value });

export const REPORTS = [
  { id: "top-creatives", section: "reports", metrics: ["purchases", "roas", "cpa", "spend"], more: ["value", "ctr", "cpc", "impressions", "aov"] },
  { id: "all-active", section: "reports", filters: [only("status", "ACTIVE")], metrics: ["roas", "spend", "ctr", "cpc"], more: ["purchases", "cpa", "cpm"] },
  { id: "new-launches", section: "reports", screen: "launches" },
  { id: "top-hooks", section: "reports", filters: [only("format", "video")], metrics: ["roas", "spend", "hookScore", "hook"], more: ["hold", "ctr", "cpm"], sort: "hookScore", need: "video" },
  { id: "top-clicks", section: "reports", metrics: ["roas", "spend", "ctr", "clickScore", "sellScore"], more: ["cpc", "clickToOrder", "lpvRate"], sort: "ctr" },
  { id: "top-copy", section: "reports", group: "body", metrics: ["roas", "spend", "ctr", "cpa"], more: ["purchases", "impressions"] },
  { id: "landing-pages", section: "reports", group: "landing", metrics: ["roas", "spend", "aov", "atc", "clickToOrder"], more: ["cpa"], need: "landing" },
  { id: "video-analysis", section: "reports", filters: [only("format", "video")], metrics: ["roas", "spend", "hookScore", "watchScore", "clickScore"], more: ["hook", "hold", "finish", "ctr"], need: "video" },
  { id: "static-analysis", section: "reports", filters: [only("format", "image")], metrics: ["roas", "spend", "ctr", "clickToOrder", "clickScore"], more: ["cpa", "cpm", "purchases"] },
  { id: "ad-type", section: "compare", group: "format", view: "bars", metrics: ["roas", "spend", "cpa", "ctr"], more: ["purchases", "cpm"] },
  { id: "video-length", section: "compare", group: "length", view: "bars", filters: [only("format", "video")], metrics: ["roas", "spend", "watchScore", "hold"], need: "video" },
  { id: "angles", section: "compare", group: "angle", view: "bars", metrics: ["roas", "spend", "cpa", "ctr"], more: ["purchases", "spendShare"] },
  { id: "period", section: "trends", compare: true, metrics: ["roas", "spend", "purchases", "ctr"], need: "before" },
  { id: "leaderboard", section: "trends", screen: "board", need: "before" },
] as const satisfies Preset[];
export type ReportId = (typeof REPORTS)[number]["id"];
export const presetOf = (id: ReportId): Preset => REPORTS.find((r) => r.id === id) ?? REPORTS[0];

/** At most this many metrics on a card. */
export const MAX_PINS = 5;
/** Under this share of the period's spend a row is listed but not scored. */
const LEAST_SHARE = 0.01;
export const leastSpend = (ads: ExploreAd[]) => Math.max(1, total(ads).now.spend * LEAST_SHARE);

export type Query = { group: Group; filters: Filter[]; sort: Sort };
export type Result = { rows: Row[]; scope: Scope };

/**
 * A report's rows. Filters on the ad come first, so scores and shares are of
 * what is in view; a filter on a number then hides rows without changing them.
 */
export function explore(ads: ExploreAd[], q: Query, least: number): Result {
  const kept = ads.filter((a) => q.filters.every((f) => passes(a, f)));
  const scope = total(kept);
  const rows = group(kept, q.group);
  score(rows, least, scope);
  const shown = rows.filter((r) =>
    q.filters.every((f) => {
      if (f.on !== "metric") return true;
      const v = valueOf(r, f.metric, scope);
      return v !== null && OPS[f.op](v, f.value);
    }),
  );
  return { rows: shown.sort(byKey(q.sort, scope)), scope };
}

/* ------------------------------------------------------------ badges ---- */

export type Badge = "claims" | "winner" | "new" | "up" | "down" | Score;
/** Carries at least this share of the spend, with its ROAS at the target. */
const BIG_SHARE = 0.05;
const NEW_DAYS = 7;
/** A share of the spend that moved this much. */
const MOVED = 0.2;

/** What a row has earned in this view, three at most, the most telling first. */
export function badgesOf(r: Row, { scope, target, least, to }: { scope: Scope; target: number | null; least: number; to: string }): Badge[] {
  const out: Badge[] = [];
  const share = per(r.now.spend, scope.now.spend) ?? 0;
  if (r.claims.length) out.push("claims");
  if (target !== null && (per(r.now.value, r.now.spend) ?? 0) >= target && share >= BIG_SHARE) out.push("winner");
  const was = r.before && scope.before ? per(r.before.spend, scope.before.spend) : null;
  if (r.launched !== null && r.launched > addDays(to, -NEW_DAYS)) out.push("new");
  else if (was && r.now.spend >= least) {
    const moved = share / was - 1;
    if (moved >= MOVED) out.push("up");
    else if (moved <= -MOVED) out.push("down");
  }
  for (const s of SCORE_KEYS) if ((r.scores[s] ?? 0) >= TOP_SCORE) out.push(s);
  return out.slice(0, 3);
}

/* ---------------------------------------------------------- launches ---- */

export const GOALS: Metric[] = ["roas", "cpa", "ctr", "clickToOrder", "cpc", "aov"];
/** Launched in the last so many days; 0 is any time. */
export const WINDOWS = [7, 14, 30, 60, 90, 0];
export type Stage = "launched" | "reached" | "won";
export type LaunchQuery = { goal: { metric: Metric; op: Op; value: number }; days: number; enough: number; stage: Stage; sort: Sort };

/** The Monday of a day's week. */
export const weekOf = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

/** What was launched lately, in weeks, and which of it reached the goal once it had spent enough to tell. */
export function launches(ads: ExploreAd[], q: LaunchQuery, least: number, to: string) {
  const { rows, scope } = explore(ads, { group: "creative", filters: [], sort: q.sort }, least);
  const since = q.days ? addDays(to, 1 - q.days) : "";
  const list: Record<Stage, Row[]> = { launched: rows.filter((r) => r.launched !== null && r.launched >= since), reached: [], won: [] };
  list.reached = list.launched.filter((r) => r.now.spend >= q.enough);
  list.won = list.reached.filter((r) => {
    const v = valueOf(r, q.goal.metric, scope);
    return v !== null && OPS[q.goal.op](v, q.goal.value);
  });
  const won = new Set(list.won);
  const weeks = new Map<string, Row[]>();
  for (const r of list[q.stage]) {
    const week = weekOf(r.launched ?? to);
    weeks.set(week, [...(weeks.get(week) ?? []), r]);
  }
  const oldest = q.sort.key === "launched" && q.sort.up;
  return {
    scope,
    rows,
    won,
    count: { launched: list.launched.length, reached: list.reached.length, won: list.won.length },
    weeks: [...weeks].sort(([a], [b]) => (oldest ? a.localeCompare(b) : b.localeCompare(a))).map(([start, inWeek]) => ({ start, rows: inWeek })),
  };
}

/* ------------------------------------------------------- leaderboard ---- */

export type Shift = "up" | "down" | "launched" | "paused";

/** Creatives by spend, each with the places it moved, and those whose spend moved most. */
export function leaderboard(ads: ExploreAd[], least: number, from: string) {
  const { rows, scope } = explore(ads, { group: "creative", filters: [], sort: { key: "spend", up: false } }, least);
  const was = (r: Row) => r.before?.spend ?? 0;
  const place = new Map([...rows].filter((r) => was(r) > 0).sort((a, b) => was(b) - was(a)).map((r, i) => [r.key, i]));
  const biggest = (keep: (r: Row) => boolean) =>
    rows.filter(keep).sort((a, b) => Math.abs(b.now.spend - was(b)) - Math.abs(a.now.spend - was(a)));
  const shifts: Record<Shift, Row[]> = {
    up: biggest((r) => was(r) > 0 && r.now.spend >= was(r) * (1 + MOVED)),
    down: biggest((r) => was(r) > 0 && r.now.spend <= was(r) * (1 - MOVED)),
    launched: biggest((r) => r.launched !== null && r.launched >= from),
    paused: biggest((r) => !r.live && r.ads.some((a) => a.status === "PAUSED") && was(r) > 0),
  };
  return {
    scope,
    shifts,
    // Places up are positive; null for one that did not run before.
    ranked: rows.map((row, i) => ({ row, moved: place.has(row.key) ? (place.get(row.key) ?? 0) - i : null })),
  };
}

/* -------------------------------------------------------------- days ---- */

/** Days summed into weeks, each named by its Monday. */
export function byWeek(days: DayTotals[]): DayTotals[] {
  const weeks = new Map<string, DayTotals>();
  for (const d of days) {
    const day = weekOf(d.day);
    const w = weeks.get(day) ?? { day, ...zero() };
    addTo(w, d);
    weeks.set(day, w);
  }
  return [...weeks.values()];
}
