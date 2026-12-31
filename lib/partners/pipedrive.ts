import "server-only";
import type { Package } from "./buyers";
import { isEgyptian } from "./forms";
import type { Stage } from "./types";

/**
 * Pipedrive, for the partner portal. Each partner has a card in the Partners
 * pipeline. A client a partner refers becomes a deal in KMPN Commerce, labelled
 * Referral and with the partner's name in its Partner field, and where that deal
 * gets to becomes the referral's status (./notion.ts keeps it on the referral's row). The client is the deal's
 * contact, with the phone, and the company its organization.
 *
 * A media buyer has a card in the Media Buyers pipeline instead, and the clients
 * they send are labelled Media Buyer Referral; one outside Egypt goes to KMPN
 * Commerce SA.
 *
 * A deal remembers its row in Notion in `channel_id`, so neither side needs a new
 * field (Pipedrive leaves `origin_id` empty). Commissions, deal values and
 * partners' emails are never sent.
 *
 * Off, with everything else as it was, until PIPEDRIVE_API_TOKEN is set.
 */

const HOST = "https://kmpn.pipedrive.com";
const TIE = "kmpn-portal:";
const PARTNER_TIE = "kmpn-partner:";

/** KMPN Commerce, and its first stage: where a referred client starts. */
const SALES = { pipeline_id: 1, stage_id: 1 };
/** KMPN Commerce SA, at Qualified. */
const SALES_SA = { pipeline_id: 3, stage_id: 11 };
/** The label that says where such a deal came from. */
const REFERRAL = "Referral";
const BUYER_REFERRAL = "Media Buyer Referral";
/** Partners, at Listed: the partners themselves, once their portal is open. The team moves the card on. */
const PARTNERS = { pipeline_id: 5, stage_id: 21 };
/** Media Buyers. The ids of its stages go up in their order: Listed 16 … First Referral 20. */
const BUYERS = { pipeline_id: 4, registered: 19, referred: 20 };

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
  5: "Closed Won", // Contract Signed & Payment Paid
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

/** The company of exactly this name; undefined when there is none. */
async function findCompany(name: string, signal: AbortSignal): Promise<number | undefined> {
  const search = new URLSearchParams({ term: name.slice(0, 100), fields: "name", exact_match: "true", limit: "1" });
  const found = await call<{ items: { item: { id: number } }[] }>(`v2/organizations/search?${search}`, signal);
  return found.data.items[0]?.item.id;
}

const makeCompany = async (name: string, signal: AbortSignal) => (await call<{ id: number }>("v2/organizations", signal, { name })).data.id;

/** The company of exactly this name, made when there is none. */
const companyId = async (name: string, signal: AbortSignal) => (await findCompany(name, signal)) ?? (await makeCompany(name, signal));

type Option = { id: number; label: string };
type Field = { field_code: string; field_name: string; options?: Option[] | null; is_custom_field: boolean };
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The option of this name in a field with a list, added when it is missing. */
async function optionOf(field: Field, label: string, signal: AbortSignal): Promise<number | undefined> {
  const has = field.options?.find((o) => sameName(o.label, label));
  return (has ?? (await call<Option[]>(`v2/dealFields/${field.field_code}/options`, signal, [{ label }])).data.find((o) => sameName(o.label, label)))?.id;
}

/**
 * Where the deal came from: its label, "Referral" as its source channel
 * when the company's list of channels has one, and the partner in the deal's own
 * field "Partner" (made the first time). Any of them that Pipedrive refuses is left
 * out: a deal without it is better than no deal.
 */
async function sourceOf(partner: string, labelled: string, signal: AbortSignal) {
  const failed = (what: string) => (err: unknown) => void console.error(`[partners] pipedrive ${what}:`, why(err));
  const { data: fields } = await call<Field[]>("v2/dealFields?limit=500", signal);
  const labels = fields.find((f) => f.field_code === "label_ids");
  const label = labels && (await optionOf(labels, labelled, signal).catch(failed("label")));
  const channel = fields.find((f) => f.field_code === "channel")?.options?.find((o) => sameName(o.label, REFERRAL))?.id;
  const custom = async () => {
    const field =
      fields.find((f) => f.is_custom_field && sameName(f.field_name, "Partner")) ??
      (await call<Field>("v2/dealFields", signal, { field_name: "Partner", field_type: "enum", options: [{ label: partner }] })).data;
    const id = await optionOf(field, partner, signal);
    return id ? { [field.field_code]: id } : undefined;
  };
  return { channel, label_ids: label ? [label] : undefined, custom_fields: (await custom().catch(failed("partner field"))) || undefined };
}

/** Every deal the query finds; Pipedrive leaves out deleted and archived ones. */
async function listDeals(query: string, signal: AbortSignal): Promise<PipedriveDeal[]> {
  const all: PipedriveDeal[] = [];
  let cursor: string | null | undefined;
  do {
    const page: Answer<PipedriveDeal[] | null> = await call(`${query}limit=500${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, signal);
    all.push(...(page.data ?? []));
    cursor = page.additional_data?.next_cursor;
  } while (cursor);
  return all;
}

/** The contact with this phone number, whoever added it; null when there is none. */
async function contactWith(phone: string, signal: AbortSignal): Promise<number | null> {
  const search = new URLSearchParams({ term: phone, fields: "phone", exact_match: "true", limit: "1" });
  const found = await call<{ items: { item: { id: number } }[] }>(`v2/persons/search?${search}`, signal);
  return found.data.items[0]?.item.id ?? null;
}

export type Referral = { pageId: string; partner: string; client: string; phone?: string; company?: string; service: string; store: string | null; buyer?: boolean; package?: Package | null };

/** The new deal's link. Throws when it was not made. */
export async function createReferralDeal(r: Referral): Promise<string> {
  // The partner's form waits for this.
  const signal = AbortSignal.timeout(12_000);
  const [org, known, source] = await Promise.all([
    r.company ? companyId(r.company, signal) : undefined,
    r.phone ? contactWith(r.phone, signal) : null,
    sourceOf(r.partner, r.buyer ? BUYER_REFERRAL : REFERRAL, signal).catch((err) => void console.error("[partners] pipedrive source:", why(err))),
  ]);
  const person =
    known ??
    (
      await call<{ id: number }>("v2/persons", signal, {
        name: r.client,
        org_id: org,
        phones: r.phone ? [{ value: r.phone, primary: true, label: "mobile" }] : undefined,
      })
    ).data.id;
  const channel_id = TIE + plainId(r.pageId);
  const { data: deal } = await call<{ id: number; channel_id?: string | null }>("v2/deals", signal, {
    title: `${r.client} (via ${r.partner})`,
    person_id: person,
    org_id: org,
    ...(r.buyer && r.phone && !isEgyptian(r.phone) ? SALES_SA : SALES),
    ...source,
    channel_id,
  });
  // Without it the status would never come back.
  if (deal.channel_id !== channel_id) {
    await call(`v2/deals/${deal.id}`, signal, { channel_id }, "PATCH").catch((err) => console.error("[partners] pipedrive tie:", why(err)));
  }
  const lines = [
    `${r.buyer ? "ترشيح من ميديا باير" : "ترشيح من بوابة الشركاء"}: ${r.partner}`,
    `محتاج: ${r.service}`,
    r.package ? `الباقة المتوقعة: ${r.package}` : "",
    r.store ? `الموقع: ${r.store}` : "",
  ];
  try {
    await call("v1/notes", signal, { deal_id: deal.id, content: lines.filter(Boolean).map(html).join("<br>") });
  } catch (err) {
    console.error("[partners] pipedrive note:", why(err));
  }
  return `${HOST}/deal/${deal.id}`;
}

type PipedriveDeal = { id: number; title: string; org_id?: number | null; channel_id?: string | null; stage_id: number; status: string };

/**
 * Gives each of these partners a card in the Partners pipeline. One that has a
 * card, open, lost or archived, keeps it as it is; a card the team made by hand
 * (the partner's name, or its company) counts too.
 *
 * Two visits, or a visit and the hourly run, can both find no card and both make
 * one. So each looks again once it has made its own, and takes it back when an
 * older one is there: whichever came first stays. The company is made after that,
 * so there is one of it too.
 */
export async function addPartnerCards(partners: { id: string; name: string }[]): Promise<void> {
  const signal = AbortSignal.timeout(20_000);
  const inPipeline = `pipeline_id=${PARTNERS.pipeline_id}&`;
  const cards = (await Promise.all([listDeals(`v2/deals?${inPipeline}`, signal), listDeals(`v2/deals/archived?${inPipeline}`, signal)])).flat();
  for (const p of partners) {
    const channel_id = PARTNER_TIE + plainId(p.id);
    const name = p.name.trim().toLowerCase();
    const isTheirs = (c: PipedriveDeal) => c.channel_id === channel_id || c.title.trim().toLowerCase() === name;
    if (cards.some(isTheirs)) continue;
    const org_id = await findCompany(p.name, signal);
    if (org_id && cards.some((c) => c.org_id === org_id)) continue;
    const { data: made } = await call<{ id: number }>("v2/deals", signal, { title: p.name, org_id, ...PARTNERS, channel_id });
    if ((await listDeals(`v2/deals?${inPipeline}`, signal)).some((c) => c.id < made.id && isTheirs(c))) {
      await call(`v2/deals/${made.id}`, signal, undefined, "DELETE");
      continue;
    }
    if (!org_id) {
      await call(`v2/deals/${made.id}`, signal, { org_id: await makeCompany(p.name, signal) }, "PATCH");
    }
  }
}

/**
 * Gives each of these media buyers one card in the Media Buyers pipeline, at
 * Registered, or at First Referral once they have sent a client. A card the team
 * made by hand before they signed up (their name, not tied to anyone) becomes
 * theirs. An open card only moves forward; a won, lost or archived one stays.
 */
export async function addBuyerCards(buyers: { id: string; name: string; referred: boolean }[]): Promise<void> {
  const signal = AbortSignal.timeout(20_000);
  const { pipeline_id, registered, referred } = BUYERS;
  const [cards, archived] = await Promise.all([
    listDeals(`v2/deals?pipeline_id=${pipeline_id}&`, signal),
    listDeals(`v2/deals/archived?pipeline_id=${pipeline_id}&`, signal),
  ]);
  for (const b of buyers) {
    const channel_id = PARTNER_TIE + plainId(b.id);
    const stage_id = b.referred ? referred : registered;
    const tied = (c: PipedriveDeal) => c.channel_id === channel_id;
    if (archived.some(tied)) continue;
    const card = cards.find(tied) ?? cards.find((c) => !c.channel_id?.startsWith(PARTNER_TIE) && sameName(c.title, b.name));
    if (card) {
      const forward = card.status === "open" && card.stage_id < stage_id;
      if (!forward && tied(card)) continue;
      Object.assign(card, { channel_id, ...(forward ? { stage_id } : {}) });
      await call(`v2/deals/${card.id}`, signal, { channel_id, ...(forward ? { stage_id } : {}) }, "PATCH");
      continue;
    }
    const { data: made } = await call<{ id: number }>("v2/deals", signal, { title: b.name, pipeline_id, stage_id, channel_id });
    // Two visits at once can both make one: the older stays (see addPartnerCards).
    if ((await listDeals(`v2/deals?pipeline_id=${pipeline_id}&`, signal)).some((c) => c.id < made.id && tied(c))) {
      await call(`v2/deals/${made.id}`, signal, undefined, "DELETE");
    }
  }
}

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
    for (const d of await listDeals("v2/deals?", signal)) {
      if (!d.channel_id?.startsWith(TIE)) continue;
      const stage = d.status === "won" ? "Closed Won" : d.status === "lost" ? "Not a Fit" : (STATUS[d.stage_id] ?? null);
      stages.set(d.channel_id.slice(TIE.length), stage);
    }
    return stages;
  } catch (err) {
    console.error("[partners] pipedrive:", why(err));
    return null;
  }
}

export const stageOf = (stages: Map<string, Stage | null>, pageId: string) => stages.get(plainId(pageId));
