import "server-only";
import type { ExploreAd } from "./explore";
import { store } from "./store";
import { claimsIn, tagsOf } from "./tags";
import {
  addDays,
  addTo,
  daysBetween,
  isDay,
  lastFullDay,
  todayIn,
  zero,
  type Account,
  type Ad,
  type DayTotals,
  type Format,
  type Totals,
} from "./types";
import { barFor, verdictOf, type Bar, type Verdict } from "./verdict";

/** One account's creatives over a period, against the period just before it. */

export type RangeId = "today" | "yd" | "7d" | "14d" | "30d" | "tm" | "lm" | "all" | "custom";
export type Range = { id: RangeId; label: string; from: string; to: string };
export type ReportQuery = { range?: string; from?: string; to?: string; ads?: string };

export type CreativeAd = { id: string; name: string; campaign: string; active: boolean; spend: number };
export type Creative = {
  key: string;
  name: string;
  format: Format;
  cover: string | null;
  /** An ad to play the video through (see the video route), when there is a video. */
  videoAd: string | null;
  /** That video's length in seconds, once it is known. */
  length: number | null;
  active: boolean;
  launched: string | null;
  headline: string;
  body: string;
  previewUrl: string | null;
  ads: CreativeAd[];
  now: Totals;
  before: Totals | null;
  verdict: Verdict | null;
};

export type Report = {
  range: Range & { days: number };
  presets: Range[];
  before: { from: string; to: string } | null;
  /** The last day held from start to end; every period but today's ends by it. */
  lastDay: string;
  /** Sales campaigns only, or every campaign. */
  salesOnly: boolean;
  /** Whether the account ran anything but sales campaigns in the period. */
  hasOther: boolean;
  total: Totals;
  totalBefore: Totals | null;
  days: DayTotals[];
  creatives: Creative[];
  /** Each ad on its own, for the ready-made reports; the team's page only. */
  ads: ExploreAd[] | null;
  bar: Bar | null;
};

/** Conversion campaigns, under Meta's current objective and the older ones still on old campaigns. */
const SALES = new Set(["OUTCOME_SALES", "CONVERSIONS", "PRODUCT_CATALOG_SALES"]);

export function presetsFor(first: string, last: string): Range[] {
  const month = `${last.slice(0, 8)}01`;
  const lastMonthEnd = addDays(month, -1);
  const list: Range[] = [
    { id: "yd", label: "آخر يوم", from: last, to: last },
    { id: "7d", label: "آخر 7 أيام", from: addDays(last, -6), to: last },
    { id: "14d", label: "آخر 14 يوم", from: addDays(last, -13), to: last },
    { id: "30d", label: "آخر 30 يوم", from: addDays(last, -29), to: last },
    { id: "tm", label: "الشهر ده", from: month, to: last },
    { id: "lm", label: "الشهر اللي فات", from: `${lastMonthEnd.slice(0, 8)}01`, to: lastMonthEnd },
    { id: "all", label: "كل الأيام", from: first, to: last },
  ];
  return list.filter((p) => p.to >= first).map((p) => (p.from < first ? { ...p, from: first } : p));
}

/** `newest` is the last day held at all: today, when its first hours are in. */
function pickRange(q: ReportQuery, presets: Range[], first: string, newest: string): Range {
  if (q.range === "custom" && isDay(q.from) && isDay(q.to)) {
    const [a, b] = [q.from, q.to].sort();
    const from = a < first ? first : a;
    const to = b > newest ? newest : b;
    if (from <= to) return { id: "custom", label: "مدة مختارة", from, to };
  }
  return presets.find((p) => p.id === q.range) ?? presets.find((p) => p.id === "14d") ?? presets[presets.length - 1];
}

/**
 * The period to compare with, or null when its days are not all held. A
 * calendar month goes against the same days of the month before it; anything
 * else against the same number of days just before.
 */
function periodBefore(range: Range, first: string) {
  const end = addDays(range.from, -1);
  if ((range.id === "tm" || range.id === "lm") && range.from.endsWith("-01")) {
    const from = `${end.slice(0, 8)}01`;
    const same = addDays(from, daysBetween(range.from, range.to) - 1);
    return from >= first ? { from, to: same < end ? same : end } : null;
  }
  const from = addDays(range.from, -daysBetween(range.from, range.to));
  return from >= first ? { from, to: end } : null;
}

/** An ad's name without what Ads Manager and habit add to it: "- Copy 2", hidden marks, doubled spaces. */
const cleanName = (name: string) =>
  name
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/(\s*[-–—]\s*copy(\s*\d+)?)+\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

export async function loadReport(account: Account, q: ReportQuery, { team = false } = {}): Promise<Report | null> {
  const { loadedFrom: first, syncedTo: newest } = account;
  const last = lastFullDay(account);
  if (!first || !newest || !last || last < first) return null;
  const db = store();
  const presets = presetsFor(first, last);
  const today = todayIn(account.timezone);
  if (newest === today) presets.unshift({ id: "today", label: "النهارده", from: today, to: today });
  const range = pickRange(q, presets, first, newest);
  // Hours against whole days would show a drop that is not there, and are too few to judge a creative on.
  const partial = range.to > last;
  const before = partial ? null : periodBefore(range, first);
  const salesOnly = q.ads !== "all";

  const [ads, now, was] = await Promise.all([
    db.ads(account.id),
    db.totals(account.id, range.from, range.to),
    before ? db.totals(account.id, before.from, before.to) : null,
  ]);
  const isSales = (a: Ad) => SALES.has(a.objective);
  const shown = ads.filter((a) => (!salesOnly || isSales(a)) && (now.has(a.adId) || was?.has(a.adId)));
  const days = shown.length
    ? await db.daily(account.id, range.from, range.to, salesOnly ? shown.map((a) => a.adId) : undefined)
    : [];

  const sum = (from: Map<string, Totals>, list: Ad[]) => {
    const t = zero();
    for (const a of list) {
      const row = from.get(a.adId);
      if (row) addTo(t, row);
    }
    return t;
  };
  const total = sum(now, shown);
  const bar = barFor(total, account.target, account.floor);

  const groups = new Map<string, Ad[]>();
  for (const a of shown) {
    const key = a.creativeKey || `ad:${a.adId}`;
    const list = groups.get(key);
    if (list) list.push(a);
    else groups.set(key, [a]);
  }

  const spend = (a: Ad) => now.get(a.adId)?.spend ?? 0;
  const creatives: (Creative & { thumb: string | null })[] = [];
  const each: ExploreAd[] = [];
  for (const [key, list] of groups) {
    const t = sum(now, list);
    if (t.spend <= 0) continue;
    const bySpend = [...list].sort((a, b) => spend(b) - spend(a));
    const top = bySpend[0];
    const withVideo = bySpend.find((a) => a.videoId);
    // Only days this creative ran in: one that is new has nothing before it.
    const old = was && list.some((a) => was.has(a.adId)) ? sum(was, list) : null;
    const creative: Creative & { thumb: string | null } = {
      key,
      name: cleanName(top.name) || "من غير اسم",
      format: top.format,
      thumb: bySpend.find((a) => a.thumb)?.thumb ?? null,
      cover: null,
      videoAd: withVideo?.adId ?? null,
      length: withVideo?.videoLength ?? null,
      active: list.some((a) => a.status === "ACTIVE"),
      launched: list.map((a) => a.launched).filter((d) => d !== null).sort()[0] ?? null,
      headline: bySpend.find((a) => a.headline)?.headline ?? "",
      body: bySpend.find((a) => a.body)?.body ?? "",
      previewUrl: bySpend.find((a) => a.previewUrl)?.previewUrl ?? null,
      ads: bySpend
        .filter((a) => spend(a) > 0)
        .map((a) => ({ id: a.adId, name: a.name, campaign: a.campaign, active: a.status === "ACTIVE", spend: spend(a) })),
      now: t,
      before: old,
      verdict: bar && !partial ? verdictOf(t, old, bar) : null,
    };
    creatives.push(creative);
    if (!team) continue;
    for (const a of list) {
      each.push({
        id: a.adId,
        name: a.name,
        campaign: a.campaign,
        adset: a.adset,
        status: a.status,
        creative: key,
        creativeName: creative.name,
        live: creative.active,
        verdict: creative.verdict,
        format: a.format,
        length: a.videoLength ?? creative.length,
        launched: a.launched,
        headline: a.headline,
        body: a.body.trim(),
        landing: a.landing ?? "",
        tags: tagsOf(account.slug, a.name),
        claims: claimsIn(account.slug, a.body),
        now: now.get(a.adId) ?? zero(),
        before: was?.get(a.adId) ?? null,
      });
    }
  }
  creatives.sort((a, b) => b.now.spend - a.now.spend);

  const urls = await db.mediaUrls(creatives.flatMap((c) => (c.thumb ? [c.thumb] : [])));
  return {
    range: { ...range, days: daysBetween(range.from, range.to) },
    presets,
    before,
    lastDay: last,
    salesOnly,
    hasOther: ads.some((a) => !isSales(a) && now.has(a.adId)),
    total,
    totalBefore: was ? sum(was, shown) : null,
    days,
    creatives: creatives.map(({ thumb, ...c }) => ({ ...c, cover: thumb ? (urls.get(thumb) ?? null) : null })),
    ads: team ? each : null,
    bar,
  };
}

/**
 * The report as a client sees it: the same numbers, without KMPN's verdicts
 * and the names of its campaigns.
 */
export const forClient = (r: Report): Report => ({
  ...r,
  creatives: r.creatives.map((c) => ({ ...c, verdict: null, ads: c.ads.map((a) => ({ ...a, campaign: "" })) })),
});

export type AccountSummary = { account: Account; now: Totals | null; before: Totals | null };

/** Every account with its last 7 days, for the list. */
export async function loadAccounts(): Promise<AccountSummary[]> {
  const db = store();
  const accounts = await db.accounts();
  return Promise.all(
    accounts.map(async (account) => {
      const { loadedFrom: first } = account;
      const to = lastFullDay(account);
      if (!to || !first || to < first) return { account, now: null, before: null };
      const from = addDays(to, -6);
      const whole = addDays(to, -13) >= first;
      const [ads, now, was] = await Promise.all([
        db.ads(account.id),
        db.totals(account.id, from, to),
        whole ? db.totals(account.id, addDays(to, -13), addDays(to, -7)) : null,
      ]);
      // The same campaigns the report opens on, so the two never disagree.
      const sales = new Set(ads.filter((a) => SALES.has(a.objective)).map((a) => a.adId));
      const sum = (m: Map<string, Totals>) => {
        const t = zero();
        for (const [id, row] of m) if (sales.has(id)) addTo(t, row);
        return t;
      };
      return { account, now: sum(now), before: was ? sum(was) : null };
    }),
  );
}

/** The days of some of the account's ads together, for a creative's window or a line on the trend. */
export const loadCreativeDays = (accountId: string, from: string, to: string, adIds: string[]) =>
  store().daily(accountId, from, to, adIds);

export async function accountBySlug(slug: string): Promise<Account | null> {
  return (await store().accounts()).find((a) => a.slug === slug) ?? null;
}
