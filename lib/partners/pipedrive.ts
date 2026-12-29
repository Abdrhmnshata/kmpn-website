import "server-only";
import type { Stage } from "./types";

/**
 * Pipedrive, for the clients partners refer in their portal. A new referral
 * becomes a deal in the sales pipeline, and where that deal gets to becomes the
 * referral's status (./notion.ts keeps it on the referral's row).
 *
 * A deal remembers its referral in `channel_id`, so neither side needs a new
 * field (Pipedrive leaves `origin_id` empty). Commissions, deal values and
 * partners' emails are never sent.
 *
 * Off, with everything else as it was, until PIPEDRIVE_API_TOKEN is set.
 */

const HOST = "https://kmpn.pipedrive.com";
const TIE = "kmpn-portal:";

/** KMPN Commerce, and its first stage. */
const PIPELINE = 1;
const FIRST_STAGE = 1;

/**
 * What the partner sees for each stage of the three sales pipelines (the ids
 * stay when a stage is renamed). A stage missing here changes nothing.
 */
const STATUS: Record<number, Stage> = {
  // KMPN Commerce
  1: "Under Review", // Qualified
  2: "Client Contacted", // Contact Made
  3: "Meeting Scheduled", // Demo Scheduled
  4: "Meeting Scheduled", // Proposal Made
  5: "Closed Won", // Done Deal: the team leaves these deals open
  // KMPN Digital.
  6: "Under Review", // Qualified
  7: "Client Contacted", // Contact Made
  8: "Meeting Scheduled", // Meet (Offline - Online)
  9: "Meeting Scheduled", // Proposal Made
  10: "Meeting Scheduled", // Negotiation Started
  // KMPN Commerce SA
  11: "Under Review", // Qualified
  12: "Client Contacted", // Contact Made
  13: "Meeting Scheduled", // Demo Scheduled
  14: "Meeting Scheduled", // Proposal Made
  15: "Meeting Scheduled", // Negotiations Started
};

const token = () => process.env.PIPEDRIVE_API_TOKEN?.trim() ?? "";
export const isPipedriveConfigured = () => Boolean(token());

type Answer<T> = { data: T; additional_data?: { next_cursor?: string | null } | null };

/** Never tried twice: a lost answer may hide a deal that was made. */
async function call<T>(path: string, signal: AbortSignal, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<Answer<T>> {
  const res = await fetch(`${HOST}/api/${path}`, {
    method,
    headers: { "x-api-token": token(), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (!res.ok) throw new Error(`Pipedrive ${res.status} on ${path.split("?")[0]}: ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<Answer<T>>;
}

const why = (err: unknown) => (err instanceof Error ? err.message : err);
const plainId = (id: string) => id.replace(/-/g, "").toLowerCase();
const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The company of exactly this name, made when there is none. */
async function companyId(name: string, signal: AbortSignal): Promise<number> {
  const search = new URLSearchParams({ term: name.slice(0, 100), fields: "name", exact_match: "true", limit: "1" });
  const found = await call<{ items: { item: { id: number } }[] }>(`v2/organizations/search?${search}`, signal);
  return found.data.items[0]?.item.id ?? (await call<{ id: number }>("v2/organizations", signal, { name })).data.id;
}

export type Referral = { pageId: string; partner: string; client: string; service: string; store: string | null };

/** The new deal's link. Throws when it was not made. */
export async function createReferralDeal(r: Referral): Promise<string> {
  // The partner's form waits for this.
  const signal = AbortSignal.timeout(8000);
  const org = await companyId(r.client, signal);
  const channel_id = TIE + plainId(r.pageId);
  const { data: deal } = await call<{ id: number; channel_id?: string | null }>("v2/deals", signal, {
    title: `${r.client} (via ${r.partner})`,
    org_id: org,
    pipeline_id: PIPELINE,
    stage_id: FIRST_STAGE,
    channel_id,
  });
  // Without it the status would never come back.
  if (deal.channel_id !== channel_id) {
    await call(`v2/deals/${deal.id}`, signal, { channel_id }, "PATCH").catch((err) => console.error("[partners] pipedrive tie:", why(err)));
  }
  const lines = [`ترشيح من بوابة الشركاء: ${r.partner}`, `محتاج: ${r.service}`, r.store ? `الموقع: ${r.store}` : ""];
  try {
    await call("v1/notes", signal, { deal_id: deal.id, content: lines.filter(Boolean).map(html).join("<br>") });
  } catch (err) {
    console.error("[partners] pipedrive note:", why(err));
  }
  return `${HOST}/deal/${deal.id}`;
}

type PipedriveDeal = { channel_id?: string | null; stage_id: number; status: string };

/**
 * The status of every referral that has a deal, by its Notion id without
 * dashes; null for a stage that is not in STATUS. Deleted and archived deals
 * are not given by Pipedrive, so their referrals keep the status they had.
 * Null altogether when Pipedrive is off or does not answer.
 */
export async function referralStages(): Promise<Map<string, Stage | null> | null> {
  if (!isPipedriveConfigured()) return null;
  try {
    const signal = AbortSignal.timeout(8000);
    const stages = new Map<string, Stage | null>();
    let cursor: string | null | undefined;
    do {
      const page: Answer<PipedriveDeal[] | null> = await call(`v2/deals?limit=500${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, signal);
      for (const d of page.data ?? []) {
        if (!d.channel_id?.startsWith(TIE)) continue;
        const stage = d.status === "won" ? "Closed Won" : d.status === "lost" ? "Not a Fit" : (STATUS[d.stage_id] ?? null);
        stages.set(d.channel_id.slice(TIE.length), stage);
      }
      cursor = page.additional_data?.next_cursor;
    } while (cursor);
    return stages;
  } catch (err) {
    console.error("[partners] pipedrive:", why(err));
    return null;
  }
}

export const stageOf = (stages: Map<string, Stage | null>, pageId: string) => stages.get(plainId(pageId));
