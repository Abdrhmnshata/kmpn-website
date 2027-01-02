import "server-only";
import { accountBySlug, loadReport } from "@/lib/creative/report";
import { lastFullDay, type Totals } from "@/lib/creative/types";
import { forClients } from "./creative";

/**
 * The home's ad summary: this month up to now, today's hours included, as
 * far as the last read from Meta brought them (lib/creative/sync.ts).
 *
 * The comparison with last month stays on days that have ended: a morning
 * against a whole day would show a drop that is not there. So it has its own
 * totals (`ended`), and none on the first of a month.
 */
export type MonthToDate = {
  currency: string;
  target: number | null;
  floor: number | null;
  from: string;
  /** The last day counted: today, once its first hours are in. */
  to: string;
  /** When Meta was last read, and the clock its days follow. */
  syncedAt: string | null;
  timezone: string;
  total: Totals;
  ended: { to: string; total: Totals; before: { from: string; to: string; total: Totals } } | null;
  creatives: { key: string; name: string; cover: string | null; cur: Totals }[];
};

/** Null before the first read. */
export async function loadMonthToDate(slug: string): Promise<MonthToDate | null> {
  const account = await accountBySlug(slug);
  if (!account) throw new Error(`no ad account "${slug}" in Creative reporting`);
  const to = account.syncedTo;
  if (!to) return null;
  const from = `${to.slice(0, 8)}01`;
  const last = lastFullDay(account);
  const [now, done] = await Promise.all([
    loadReport(account, { range: "custom", from, to }),
    last && last >= from ? loadReport(account, { range: "tm" }) : null,
  ]);
  if (!now) return null;
  return {
    currency: account.currency,
    target: account.target,
    floor: account.floor,
    from: now.range.from,
    to: now.range.to,
    syncedAt: account.lastSyncAt,
    timezone: account.timezone,
    total: now.total,
    ended:
      done?.before && done.totalBefore
        ? { to: done.range.to, total: done.total, before: { ...done.before, total: done.totalBefore } }
        : null,
    creatives: now.creatives.map((c) => ({ key: c.key, name: forClients(c.name), cover: c.cover, cur: c.now })),
  };
}
