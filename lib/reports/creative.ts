import "server-only";
import { accountBySlug, loadReport, type RangeId } from "@/lib/creative/report";
import type { Format, Totals } from "@/lib/creative/types";
import { REPORT_CLIENTS } from "./clients";

/**
 * «أداء المحتوى الإعلاني» in the client's «التسليمات» and the ad summary on
 * their home: the same numbers as the team's Creative reporting
 * (lib/creative), days that have ended only, without KMPN's verdicts and the
 * names of its campaigns.
 */

export type { Totals };
export type CreativeFormat = Format;

export type CreativeRow = {
  key: string;
  name: string;
  format: CreativeFormat;
  /** Addresses the browser loads them from. */
  cover: string | null;
  video: string | null;
  /** The video's length in seconds, once it is known. */
  length: number | null;
  active: boolean;
  cur: Totals;
  prev: Totals | null;
};

export type RangePreset = { id: RangeId; label: string; from: string; to: string };

export type CreativeSummary = {
  currency: string;
  target: number | null;
  floor: number | null;
  dataTo: string;
  range: RangePreset;
  presets: RangePreset[];
  prevRange: { from: string; to: string } | null;
  total: Totals;
  prevTotal: Totals | null;
  creatives: CreativeRow[];
};

/** The periods a client picks from, in the portal's Arabic. */
const LABEL: Partial<Record<RangeId, string>> = {
  yd: "آخر يوم",
  "7d": "آخر 7 أيام",
  "14d": "آخر 14 يومًا",
  "30d": "آخر 30 يومًا",
  tm: "هذا الشهر",
  lm: "الشهر الماضي",
  all: "كل البيانات",
};
const inArabic = <T extends { id: RangeId; label: string }>(r: T): T => ({ ...r, label: LABEL[r.id] ?? r.label });

/** A name without the "(Adv+)" our ads carry for the team. */
export const forClients = (name: string) =>
  name
    .replace(/\(\s*adv\+\s*\)/gi, "")
    .replace(/\s+/g, " ")
    .replace(/[\s-]+$/, "")
    .trim() || name;

export const hasCreativeReport = (slug: string) =>
  Object.hasOwn(REPORT_CLIENTS, slug) && REPORT_CLIENTS[slug].creatives === true;

/** Each creative's numbers over a period (and the one before it), biggest spend first. Null before the first sync. */
export async function loadCreativeSummary(slug: string, rangeId?: string): Promise<CreativeSummary | null> {
  const account = await accountBySlug(slug);
  if (!account) throw new Error(`no ad account "${slug}" in Creative reporting`);
  const known = rangeId && Object.hasOwn(LABEL, rangeId) ? rangeId : undefined;
  const report = await loadReport(account, { range: known });
  if (!report) return null;
  const { range, presets, before, total, totalBefore, creatives, lastDay } = report;
  return {
    currency: account.currency,
    target: account.target,
    floor: account.floor,
    dataTo: lastDay,
    range: inArabic(range),
    presets: presets.filter((p) => LABEL[p.id]).map(inArabic),
    prevRange: before,
    total,
    prevTotal: totalBefore,
    creatives: creatives.map((c) => ({
      key: c.key,
      name: forClients(c.name),
      format: c.format,
      cover: c.cover,
      video: c.videoAd ? `/api/solutions/creative-video/${c.videoAd}` : null,
      length: c.length,
      active: c.active,
      cur: c.now,
      prev: c.before,
    })),
  };
}
