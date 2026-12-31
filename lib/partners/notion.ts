import "server-only";
import {
  isNotionConfigured,
  isTransient,
  keepComplete,
  notionCall,
  notionChoice,
  notionProp,
  notionQuery,
  notionRich,
  notionText,
  postComment,
  type NotionPage,
} from "@/lib/portal/notion";
import { PACKAGES, buyerDeal, today, type Package, type Terms } from "./buyers";
import { addBuyerCards, addPartnerCards, createReferralDeal, isPipedriveConfigured, referralStages, stageOf } from "./pipedrive";
import { buyerRates } from "./rates";
import { siteCover, siteStores, siteStudio } from "./portfolio";
import {
  CURRENCIES,
  FITS,
  PAYMENTS,
  SECTIONS,
  STAGES,
  type ClientRow,
  type Deal,
  type Direction,
  type Feedback,
  type Fit,
  type Kind,
  type Meeting,
  type Partner,
  type Payment,
  type Section,
  type ShopifyStore,
  type Stage,
  type StudioCase,
} from "./types";

/**
 * The partner portal's data, read live from Notion:
 *
 *   partners    one row per partner on "Partners Portal": who may open the
 *               portal (Portal Emails), the open sections, and the ids of the
 *               databases below that are the partner's own;
 *               A media buyer is a row too, with the Type "Media Buyer": the
 *               director's yes at /admin/signups makes it (addBuyer);
 *   clients     the partner's "Kampaign Portfolio ↔ Partners" database, where
 *               what the partner answers is written back;
 *   referrals   "Partner Referrals", shared by all, each row on one partner;
 *   meetings    the partner's own meetings database, when it has one;
 *   portfolio   KMPN's studio and Shopify lists, the same for every partner.
 *
 * A client a partner refers also becomes a deal in Pipedrive, and from then on
 * the row's Partner Status follows that deal (./pipedrive.ts).
 *
 * A database shows only once the "KMPN Portal" integration is connected to it.
 */

const DS = {
  partners: process.env.NOTION_PARTNERS_DS || "440c45aa-cc37-814b-b265-000bf41a18ff",
  referrals: process.env.NOTION_PARTNER_REFERRALS_DS || "440c45aa-cc37-81a5-82f9-000bf551abfb",
  studio: process.env.NOTION_PARTNER_STUDIO_DS || "2dac45aa-cc37-8139-9be2-000b01961f46",
  shopify: process.env.NOTION_PARTNER_SHOPIFY_DS || "2c5c45aa-cc37-81f1-b755-000b4f9898bb",
};

export const PARTNERS_TAG = "partners";
const SECONDS = 60;
const MAX_AGE_MS = 2 * 60 * 1000;

/* ------------------------------------------------------------ reading ---- */

type Place = { name?: string | null; address?: string | null };
type Page = NotionPage & { cover?: { file?: { url: string }; external?: { url: string } } | null };

const oneOf = <T extends string>(list: readonly T[], value: string): T | null =>
  (list as readonly string[]).includes(value) ? (value as T) : null;

const str = (page: Page, name: string) => notionText(notionProp(page, name));
const pick = (page: Page, name: string) => notionChoice(notionProp(page, name)) || null;
const title = (page: Page) => str(page, "title");
const web = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);
const link = (page: Page, name: string) => web(notionProp(page, name)?.url);
const day = (page: Page, name: string) => notionProp(page, name)?.date?.start?.slice(0, 10) ?? null;
const file = (page: Page, name: string) => {
  const f = notionProp(page, name)?.files?.[0];
  return web(f?.external?.url ?? f?.file?.url);
};
const place = (page: Page, name: string) => {
  const p = notionProp(page, name) as { place?: Place | null } | undefined;
  return (p?.place?.name ?? p?.place?.address)?.trim() || null;
};

const same = (a: string | undefined, b: string | undefined) =>
  Boolean(a && b) && a!.replace(/-/g, "").toLowerCase() === b!.replace(/-/g, "").toLowerCase();

/** A data source id typed in a text column; anything else there counts as empty. */
const sourceId = (text: string) => text.match(/^[0-9a-f]{8}-?(?:[0-9a-f]{4}-?){3}[0-9a-f]{12}$/i)?.[0] ?? null;

const emailsIn = (text: string) => [...new Set(text.toLowerCase().match(/[^\s@,;،<>()]+@[^\s@,;،<>()]+\.[^\s@,;،<>()]+/g) ?? [])];

export type PartnerRow = {
  id: string;
  slug: string;
  name: string;
  kind: Kind;
  active: boolean;
  emails: string[];
  sections: Section[];
  clientsSource: string | null;
  meetingsSource: string | null;
};

const OPTION: Record<Exclude<Section, "overview">, string> = {
  clients: "Clients",
  referrals: "Referrals",
  portfolio: "Portfolio",
  meetings: "Meetings",
};

const BUYER = "Media Buyer";

function partnerRow(page: Page): PartnerRow {
  const kind = pick(page, "Type") === BUYER ? "buyer" : "partner";
  // A media buyer's pages are always the same ones, and all come from the referrals.
  const open = new Set(kind === "buyer" ? [OPTION.referrals] : notionProp(page, "Sections")?.multi_select?.map((o) => o.name));
  return {
    id: page.id,
    slug: str(page, "Slug").toLowerCase() || page.id,
    name: title(page),
    kind,
    active: notionProp(page, "Active")?.checkbox === true,
    emails: emailsIn(str(page, "Portal Emails")),
    sections: SECTIONS.filter((s) => s === "overview" || open.has(OPTION[s])),
    clientsSource: sourceId(str(page, "Clients Source")),
    meetingsSource: sourceId(str(page, "Meetings Source")),
  };
}

/** Every partner, switched off ones too. Throws when Notion does not answer. */
export async function listPartners(): Promise<PartnerRow[]> {
  if (!isNotionConfigured()) return [];
  const { value } = await keepComplete(
    ["partners-v2", DS.partners],
    SECONDS,
    async () => ({ value: (await notionQuery(DS.partners)).map(partnerRow).filter((p) => p.name), complete: true }),
    [PARTNERS_TAG],
    MAX_AGE_MS,
  );
  return value;
}

export const partnerBySlug = async (slug: string) => (await listPartners()).find((p) => p.slug === slug) ?? null;

/** Straight from Notion, for a write: an email column saved from a kept copy could drop the newest address. */
export const freshPartner = async (slug: string) => (await notionQuery(DS.partners)).map(partnerRow).find((p) => p.slug === slug) ?? null;

/** The partner this address may open. The caller must have checked the address is confirmed. */
export async function partnerFor(email: string): Promise<PartnerRow | null> {
  const address = email.trim().toLowerCase();
  if (!address) return null;
  return (await listPartners()).find((p) => p.active && p.emails.includes(address)) ?? null;
}

function clientRow(page: Page): ClientRow {
  const fit = oneOf<Fit>(FITS, pick(page, "Good Fit") ?? "");
  const text = str(page, "Partner Feedback");
  const services = str(page, "Suitable Services");
  const times = str(page, "Preferred Meeting Times");
  const feedback: Feedback | null =
    fit || text || services || times
      ? { fit, text, services, times, at: notionProp(page, "Feedback Date")?.date?.start ?? "" }
      : null;
  return {
    id: page.id,
    name: title(page),
    companyStatus: pick(page, "Company Status"),
    priority: pick(page, "Priority"),
    country: place(page, "Place"),
    store: link(page, "Store Link"),
    year: pick(page, "Collaboration year"),
    since: notionProp(page, "Collaboration Date")?.date?.start ?? null,
    projectStatus: pick(page, "Projects Status"),
    feedback,
    stage: oneOf<Stage>(STAGES, pick(page, "Partner Status") ?? "") ?? (feedback ? "Under Review" : "Awaiting Feedback"),
  };
}

const dealRow = (page: Page): Deal => ({
  id: page.id,
  client: title(page),
  store: link(page, "Website"),
  from: pick(page, "Referred By") === "Partner" ? "partner" : "kmpn",
  service: str(page, "Service"),
  stage: oneOf<Stage>(STAGES, pick(page, "Partner Status") ?? "") ?? "Under Review",
  value: notionProp(page, "Deal Value")?.number ?? null,
  currency: pick(page, "Currency") ?? "EGP",
  rate: notionProp(page, "Commission Rate")?.number ?? null,
  payment: oneOf<Payment>(PAYMENTS, pick(page, "Commission Payment") ?? "") ?? "Not due yet",
  terms: {
    package: oneOf<Package>(PACKAGES, pick(page, "Package") ?? ""),
    launch: day(page, "Launch Date"),
    installments: notionProp(page, "Installments")?.checkbox === true,
    lastPaid: day(page, "Last Installment"),
  },
});

/** The team often writes the date in the title («… @2026-04-14») and leaves the column empty. */
function meetingRow(page: Page): Meeting {
  const name = title(page);
  const inTitle = name.match(/@?\s*(\d{4}-\d{2}-\d{2})/);
  return {
    id: page.id,
    name: (inTitle ? name.replace(inTitle[0], "") : name).trim(),
    date: notionProp(page, "Meet date")?.date?.start ?? inTitle?.[1] ?? null,
    status: pick(page, "Status"),
    recording: link(page, "Loom/recording"),
  };
}

const pageCover = (page: Page) => {
  const src = web(page.cover?.external?.url ?? page.cover?.file?.url);
  return src ? { src } : null;
};

function studioRow(page: Page): StudioCase {
  const row: StudioCase = {
    id: page.id,
    name: title(page),
    types: notionProp(page, "Type")?.multi_select?.map((o) => o.name) ?? [],
    market: place(page, "Market"),
    year: str(page, "Date") || null,
    status: pick(page, "Status"),
    brandBook: file(page, "Brand Book"),
    caseStudy: file(page, "Behance Link"),
  };
  return { ...row, cover: siteCover(row) ?? pageCover(page) };
}

function storeRow(page: Page): ShopifyStore {
  const row: ShopifyStore = {
    id: page.id,
    name: title(page),
    store: link(page, "Store Link"),
    status: pick(page, "Status"),
    projectStatus: pick(page, "Project Status"),
    year: pick(page, "Delivery year"),
  };
  return { ...row, cover: siteCover(row) ?? pageCover(page) };
}

type Read<T> = { rows: T[]; unread: boolean; transient: boolean };

/** One database. A failure there leaves the others standing. */
async function read<T extends { name?: string; client?: string }>(
  label: string,
  source: string | null,
  row: (page: Page) => T,
  body: Record<string, unknown> = {},
  keep: (page: Page) => boolean = () => true,
): Promise<Read<T>> {
  if (!source) return { rows: [], unread: false, transient: false };
  try {
    const rows = (await notionQuery(source, body)).filter(keep).map(row).filter((r) => r.name || r.client);
    return { rows, unread: false, transient: false };
  } catch (err) {
    console.error(`[partners] ${label}:`, err instanceof Error ? err.message : err);
    return { rows: [], unread: true, transient: isTransient(err) };
  }
}

/** Ticked in Notion for a client the partner should not see. A database without the column shows all. */
const shown = (page: Page) => notionProp(page, "Hide from Portal")?.checkbox !== true;

const RANK = ["High", "Medium", "Low"];
const rank = (c: ClientRow) => (RANK.indexOf(c.priority ?? "") + 4) % 4;
const newest = [{ timestamp: "created_time", direction: "descending" }];

/**
 * A referral that has a deal in Pipedrive takes its status from there, and the
 * row in Notion is brought up to date. What Pipedrive cannot tell stays as it is.
 */
async function followPipedrive(deals: Deal[]): Promise<Deal[]> {
  if (!deals.some((d) => d.from === "partner")) return deals;
  const stages = await referralStages();
  if (!stages) return deals;
  return Promise.all(
    deals.map(async (d) => {
      const stage = stageOf(stages, d.id);
      if (stage === undefined) return d;
      if (stage && stage !== d.stage) {
        await patch(d.id, { "Partner Status": select(stage) }).catch((err) =>
          console.error("[partners] status:", err instanceof Error ? err.message : err),
        );
      }
      return { ...d, stage: stage ?? d.stage, linked: true };
    }),
  );
}

/** Every partner's referrals, for the hourly run, so Notion is right even when no partner opens the portal. */
export async function syncReferralStages(): Promise<void> {
  if (!isNotionConfigured() || !isPipedriveConfigured()) return;
  await followPipedrive((await notionQuery(DS.referrals)).map(dealRow));
}

/** Every open partner's and media buyer's card in Pipedrive, for the hourly run. */
export async function syncPartnerCards(): Promise<void> {
  if (!isPipedriveConfigured()) return;
  const open = (await listPartners()).filter((p) => p.active);
  const buyers = open.filter((p) => p.kind === "buyer");
  await addPartnerCards(open.filter((p) => p.kind === "partner"));
  if (!buyers.length) return;
  const sent = (await notionQuery(DS.referrals)).flatMap((r) => notionProp(r, "Partner")?.relation ?? []);
  await addBuyerCards(buyers.map((b) => ({ ...b, referred: sent.some((r) => same(r.id, b.id)) })));
}

/** The same for the one who has just opened the portal, looked up once an hour at most; `referred`: a media buyer who has just sent a client. */
export async function partnerCard(row: PartnerRow, referred = false): Promise<void> {
  if (!isPipedriveConfigured()) return;
  await keepComplete(["partner-card-v2", row.id, row.name, row.kind, String(referred)], 3600, async () => {
    await (row.kind === "buyer" ? addBuyerCards([{ ...row, referred }]) : addPartnerCards([row]));
    return { value: true, complete: true };
  }).catch((err) => console.error("[partners] pipedrive card:", err instanceof Error ? err.message : err));
}

/** Only what this partner has open is read. */
async function ownData(row: PartnerRow) {
  const { value } = await keepComplete(
    ["partner-data-v4", row.kind, row.id, row.sections.join(), row.clientsSource ?? "", row.meetingsSource ?? ""],
    SECONDS,
    async () => {
      const open = (s: Section, source: string | null) => (row.sections.includes(s) ? source : null);
      const [clients, deals, meetings] = await Promise.all([
        read("clients", open("clients", row.clientsSource), clientRow, {}, shown),
        read("referrals", open("referrals", DS.referrals), dealRow, {
          filter: { property: "Partner", relation: { contains: row.id } },
          sorts: newest,
        }),
        read("meetings", open("meetings", row.meetingsSource), meetingRow),
      ]);
      const unread: Section[] = [];
      if (clients.unread) unread.push("clients");
      if (deals.unread) unread.push("referrals");
      if (meetings.unread) unread.push("meetings");
      return {
        value: {
          clients: clients.rows.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)),
          // A media buyer sees only the clients they sent themselves.
          deals: await followPipedrive(row.kind === "buyer" ? deals.rows.filter((d) => d.from === "partner") : deals.rows),
          meetings: meetings.rows.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
          unread,
        },
        complete: ![clients, deals, meetings].some((r) => r.transient),
      };
    },
    [PARTNERS_TAG],
    MAX_AGE_MS,
  );
  return value;
}

/** The two portfolio lists; the site's own copy stands in for one that cannot be read. */
async function portfolio(): Promise<Pick<Partner, "studio" | "shopify">> {
  const { value } = await keepComplete(
    ["partner-portfolio-v1", DS.studio, DS.shopify],
    SECONDS,
    async () => {
      const [studio, shopify] = await Promise.all([
        read("studio", DS.studio, studioRow, { sorts: newest }),
        read("shopify", DS.shopify, storeRow, { sorts: newest }),
      ]);
      return {
        value: {
          studio: studio.unread ? siteStudio() : studio.rows.filter((s) => s.status === "Done & Delivered"),
          shopify: shopify.unread ? siteStores() : shopify.rows.filter((s) => s.projectStatus !== "Canceled"),
        },
        complete: !studio.transient && !shopify.transient,
      };
    },
    [PARTNERS_TAG],
    MAX_AGE_MS,
  );
  return value;
}

export async function getPartner(row: PartnerRow): Promise<Partner> {
  const [own, work] = await Promise.all([
    ownData(row),
    row.sections.includes("portfolio") ? portfolio() : { studio: [], shopify: [] },
  ]);
  const partner = { slug: row.slug, name: row.name, kind: row.kind, sections: row.sections, ...own, ...work };
  if (row.kind === "partner") return partner;
  const [rates, on] = [buyerRates(), today()];
  return { ...partner, deals: own.deals.map((d) => buyerDeal(d, rates, on)) };
}

/* ------------------------------------------------------------ writing ---- */

type From = { name: string; email: string };

const PORTAL_HEADER = "من بوابة الشركاء";
const select = (name: string | null) => ({ select: name ? { name } : null });
const patch = (id: string, properties: Record<string, unknown>) => notionCall(`pages/${id}`, { properties }, "PATCH");

/** Tells KMPN with a tagged comment. What was sent is already saved, so a failure here is only logged. */
async function tell(pageId: string, from: From, message: string) {
  try {
    await postComment(pageId, PORTAL_HEADER, from, message, { hint: "↩ التفاصيل في خانات الصفحة. الكومنتات هنا مش بتظهر في البوابة." });
  } catch (err) {
    console.error("[partners] comment:", err instanceof Error ? err.message : err);
  }
}

/** The page as Notion has it now, only if it is in this database. */
async function pageIn(id: string, source: string | null): Promise<Page | null> {
  if (!source || !sourceId(id)) return null;
  try {
    const page = await notionCall<Page>(`pages/${id}`);
    return same(page.parent?.data_source_id, source) ? page : null;
  } catch (err) {
    if ((err as { status?: number }).status === 404) return null;
    throw err;
  }
}

const dealOf = async (row: PartnerRow, id: string) => {
  const page = await pageIn(id, DS.referrals);
  return page && notionProp(page, "Partner")?.relation?.some((r) => same(r.id, row.id)) ? page : null;
};

/** False when the client is not one of this partner's. */
export async function saveFeedback(row: PartnerRow, clientId: string, feedback: Feedback, from: From): Promise<boolean> {
  const page = await pageIn(clientId, row.clientsSource);
  if (!page) return false;
  // A client KMPN already moved on keeps its place.
  const waiting = clientRow(page).stage === "Awaiting Feedback";
  await patch(page.id, {
    "Good Fit": select(feedback.fit),
    "Partner Feedback": notionRich(feedback.text),
    "Suitable Services": notionRich(feedback.services),
    "Preferred Meeting Times": notionRich(feedback.times),
    "Feedback Date": { date: { start: feedback.at } },
    ...(waiting ? { "Partner Status": select("Under Review") } : {}),
  });
  await tell(page.id, from, `${row.name} ردّوا على العميل: ${title(page)}`);
  return true;
}

export type DealInput = Pick<Deal, "client" | "store" | "service" | "stage" | "value" | "currency" | "rate" | "payment" | "terms">;

const date = (start: string | null) => ({ date: start ? { start } : null });
/** Written for media buyers only: other partners' rows never need these columns. */
const termsProperties = (terms: Terms) => ({
  Package: select(terms.package),
  "Launch Date": date(terms.launch),
  Installments: { checkbox: terms.installments },
  "Last Installment": date(terms.installments ? terms.lastPaid : null),
});

const dealProperties = (deal: DealInput) => ({
  Client: { title: [{ type: "text", text: { content: deal.client.slice(0, 200) } }] },
  Website: { url: deal.store },
  Service: notionRich(deal.service),
  "Partner Status": select(deal.stage),
  "Deal Value": { number: deal.value },
  Currency: select(oneOf(CURRENCIES, deal.currency)),
  "Commission Rate": { number: deal.rate },
  "Commission Payment": select(deal.payment),
  ...(deal.terms ? termsProperties(deal.terms) : {}),
});

/** `tellFrom`: the partner's own account when it sent the client, so KMPN is notified and the client goes to Pipedrive. */
export async function addDeal(row: PartnerRow, from: Direction, deal: DealInput & { phone?: string; company?: string }, tellFrom?: From) {
  const page = await notionCall<{ id: string }>("pages", {
    parent: { type: "data_source_id", data_source_id: DS.referrals },
    properties: {
      ...dealProperties(deal),
      Partner: { relation: [{ id: row.id }] },
      "Referred By": select(from === "partner" ? "Partner" : "KMPN"),
      // Only here: the director's form does not have them, so saving it must not empty them.
      ...(deal.phone ? { Phone: { phone_number: deal.phone } } : {}),
      ...(deal.company ? { Company: notionRich(deal.company) } : {}),
    },
  });
  if (!tellFrom) return;
  let crm = "";
  if (isPipedriveConfigured()) {
    try {
      const url = await createReferralDeal({
        pageId: page.id,
        partner: row.name,
        buyer: row.kind === "buyer",
        client: deal.client,
        phone: deal.phone,
        company: deal.company,
        service: deal.service,
        store: deal.store,
        package: deal.terms?.package,
      });
      crm = `\nعلى Pipedrive: ${url}`;
    } catch (err) {
      console.error("[partners] pipedrive deal:", err instanceof Error ? err.message : err);
      crm = "\nماتأكدناش إنه نزل على Pipedrive. راجعوه هناك، ولو مش موجود ضيفوه بإيدكم.";
    }
  }
  const news = row.kind === "buyer" ? `فرصة جديدة من الميديا باير ${row.name}` : `${row.name} رشّحوا عميل جديد`;
  await tell(page.id, tellFrom, `${news}: ${deal.client}${crm}`);
}

/* ---- the director's changes (/admin/partner-portal, /admin/signups) ---- */

/** Straight from Notion: who has this address already, open or not. */
export async function holderOf(email: string): Promise<PartnerRow | null> {
  const rows = (await notionQuery(DS.partners)).map(partnerRow).filter((p) => p.emails.includes(email));
  return rows.find((p) => p.active) ?? rows[0] ?? null;
}

/** A media buyer's own row, open from now on. `about`: what they wrote about themselves, in the row's page. */
export async function addBuyer(buyer: { slug: string; name: string; email: string; about: string[] }) {
  await notionCall("pages", {
    parent: { type: "data_source_id", data_source_id: DS.partners },
    properties: {
      Partner: { title: [{ type: "text", text: { content: buyer.name.slice(0, 200) } }] },
      Type: select(BUYER),
      Slug: notionRich(buyer.slug),
      "Portal Emails": notionRich(buyer.email),
      Sections: { multi_select: [{ name: OPTION.referrals }] },
      Active: { checkbox: true },
    },
    children: buyer.about.map((line) => ({ type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: line.slice(0, 1000) } }] } })),
  });
}

export async function saveDeal(row: PartnerRow, id: string, deal: DealInput): Promise<boolean> {
  const page = await dealOf(row, id);
  if (!page) return false;
  await patch(page.id, dealProperties(deal));
  return true;
}

export async function saveStage(row: PartnerRow, clientId: string, stage: Stage): Promise<boolean> {
  const page = await pageIn(clientId, row.clientsSource);
  if (!page) return false;
  await patch(page.id, { "Partner Status": select(stage) });
  return true;
}

export const saveEmails = (row: PartnerRow, emails: string[]) => patch(row.id, { "Portal Emails": notionRich(emails.join(", ")) });

export const saveOpening = (row: PartnerRow, active: boolean, sections: Section[]) =>
  patch(row.id, {
    Active: { checkbox: active },
    Sections: { multi_select: sections.flatMap((s) => (s === "overview" ? [] : [{ name: OPTION[s] }])) },
  });
