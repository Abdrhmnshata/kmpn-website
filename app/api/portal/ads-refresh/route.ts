import { opensClients } from "@/lib/admin/auth";
import { accountBySlug } from "@/lib/creative/report";
import { syncAccount } from "@/lib/creative/sync";
import { mayViewCustomers } from "@/lib/portal/viewer";
import { reportClient } from "@/lib/reports/clients";
import { hasCreativeReport } from "@/lib/reports/creative";

/**
 * Reads the newest ad numbers from Meta for the client's home, when the ones
 * held are half an hour old (components/report/AdsRefresh.tsx asks). Vercel's
 * own timer reads them hourly (app/api/cron), whether anyone looks or not.
 *
 * For whoever may open that client's reports, and no more often than that: a
 * read within the half hour, or one that just failed, answers without Meta.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The same as syncAccount's own: it reads the newest days no sooner. */
const FRESH_MS = 30 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;
/** Room for the newest days; older ones are the hourly run's. */
const SYNC_MS = 40_000;

const failedAt = new Map<string, number>();

export async function POST(req: Request) {
  const body: unknown = await req.json().catch(() => null);
  const slug = body && typeof body === "object" && "slug" in body && typeof body.slug === "string" ? body.slug : "";
  const client = reportClient(slug);
  if (!client || !hasCreativeReport(client.slug)) return Response.json({ ok: false }, { status: 404 });
  if (!(await mayViewCustomers(client.customerIds)) && !(await opensClients())) {
    return Response.json({ ok: false }, { status: 404 });
  }

  try {
    const account = await accountBySlug(client.slug);
    if (!account?.active) return Response.json({ ok: false });
    if (account.lastSyncAt && Date.now() - Date.parse(account.lastSyncAt) < FRESH_MS) return Response.json({ ok: true });
    if (Date.now() - (failedAt.get(client.slug) ?? 0) < RETRY_MS) return Response.json({ ok: false });
    const r = await syncAccount(account, Date.now() + SYNC_MS);
    if (!r.ok && r.reason !== "busy") failedAt.set(client.slug, Date.now());
    return Response.json({ ok: r.ok });
  } catch (err) {
    failedAt.set(client.slug, Date.now());
    console.error(`[ads-refresh:${client.slug}]`, err instanceof Error ? err.message : err);
    return Response.json({ ok: false });
  }
}
