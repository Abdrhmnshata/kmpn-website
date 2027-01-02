import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { unstable_cache } from "next/cache";
import {
  CATEGORIES,
  DEFAULT_OPEN,
  MEETING_SECRET,
  MEETING_SKIP,
  MEETING_TRANSCRIPT_LINE,
  NEVER,
  SECTIONS,
  SECTION_OPTION,
  categoryOf,
  handedWith,
  meetingOpens,
  openFor,
  type Category,
  type Section,
} from "./layer";
import {
  grants,
  grantsReports,
  onlyPicked,
  readAccounts,
  resourceKey,
  writeAccounts,
  type AccountAccess,
  type PortalAccount,
} from "./access";
import { isClientResource, type CommentKind } from "./format";

/**
 * Client-portal data, read live from Notion through the layer in ./layer.ts.
 *
 *   customer   the client's row in "KC - Master Customers", matched when the
 *              client's confirmed email is in its "Portal Emails" field, with
 *              what that account may see of it (./access.ts);
 *   projects,     databases found under the client's KC page and on the page
 *   deliverables, in its "Dashboard" field, sorted into categories by title,
 *   meetings,     with only the fields the layer allows (meetings, resources
 *   resources     and tickets are read only when open for the client, see
 *                 openFor in ./layer.ts);
 *   projects      for some clients, the shared "Client Projects" instead
 *                 (SHARED_PROJECTS), and their meetings and resources likewise;
 *   deliverables  also the rows of the shared "Client Deliverables" related to
 *                 the customer, not ticked Hide from Portal;
 *   invoices      "Portal - Invoices" rows related to the customer, not Draft;
 *   contracts     "KMPN Dev Tasks" rows with Portal ticked and the customer;
 *   comments      Notion comments the client wrote on a page of theirs, and the
 *                 team's answers to them (getEditThreads);
 *   tickets       "Portal - Support Tickets", matched on the client's email.
 *
 * Uses its own token (NOTION_PORTAL_TOKEN, server-only), separate from the
 * portfolio's NOTION_TOKEN, which stays off Vercel.
 */

const NOTION_VERSION = "2025-09-03";

const DS = {
  customers:
    process.env.NOTION_PORTAL_CUSTOMERS_DS ?? "285c45aa-cc37-80c6-90fa-000ba16709d0",
  // Invoices: on the director-only Notion page "Client Portal - بوابة العملاء".
  // Tickets: on "Operation Master Page" (Account Management), for the team.
  invoices: process.env.NOTION_PORTAL_INVOICES_DS ?? "41ac45aa-cc37-818c-9130-000b6f844124",
  tickets: process.env.NOTION_PORTAL_TICKETS_DS ?? "41ac45aa-cc37-81c4-86ba-000b898f3b43",
  // "Portal - Content Library": the paid creatives delivered to each client.
  library: process.env.NOTION_PORTAL_LIBRARY_DS ?? "420c45aa-cc37-81c0-b40f-000bad3b8584",
  // "Copywrite -Tasks": the content team's pieces; rows marked Client Dashboard = Yes
  // show in the client's library with the stage they are at.
  copywrite: process.env.NOTION_PORTAL_COPYWRITE_DS ?? "1d5c45aa-cc37-8170-b1d0-000b4f3cfa38",
  // "Client Deliverables" on "Clients Portal - NEW - 2027": one database for every
  // client, each row linked to its KC customer in "Client".
  deliverables: process.env.NOTION_PORTAL_CENTRAL_DELIVERABLES_DS ?? "436c45aa-cc37-8105-8db5-000bbe018791",
  // "Client Projects" on the same page, built the same way (see SHARED_PROJECTS).
  projects: process.env.NOTION_PORTAL_CENTRAL_PROJECTS_DS ?? "436c45aa-cc37-8138-8940-000bdfd125bc",
  // "Client Meetings" there too (see SHARED_MEETINGS).
  meetings: process.env.NOTION_PORTAL_CENTRAL_MEETINGS_DS ?? "436c45aa-cc37-8137-9920-000b0785fa30",
  // "Client Resources" there too (see SHARED_RESOURCES).
  resources: process.env.NOTION_PORTAL_CENTRAL_RESOURCES_DS ?? "436c45aa-cc37-816a-9906-000b279b585b",
  // "KMPN Dev Tasks" under Business Dev.
  contracts: process.env.NOTION_PORTAL_CONTRACTS_DS ?? "267c45aa-cc37-81c6-b4d9-000b23cc93b0",
};

/**
 * Clients, by KC page id, whose requested resources come from the shared
 * "Client Resources" instead of the database under their own KC page.
 * Clients move one at a time: what one already sent through the portal is on
 * the old rows, and has to be carried over first.
 */
const SHARED_RESOURCES = new Set(["41bc45aa-cc37-808c-98fb-cece1ecc3048"]);

/**
 * The same for projects: clients whose projects come from the shared "Client
 * Projects". Its rows name their parent project, and the shared resources and
 * deliverables name their project, which is what fills a project's page.
 */
const SHARED_PROJECTS = new Set([
  "41bc45aa-cc37-808c-98fb-cece1ecc3048",
  "381c45aa-cc37-8045-803e-e170a3109eaf",
]);

/**
 * The same for meetings, and what links a meeting to its projects. A client
 * joins once their meetings are all in "Client Meetings".
 */
const SHARED_MEETINGS = new Set([
  "41bc45aa-cc37-808c-98fb-cece1ecc3048",
  "381c45aa-cc37-8045-803e-e170a3109eaf",
]);

const token = () => process.env.NOTION_PORTAL_TOKEN?.trim() ?? "";

export const isNotionConfigured = () => Boolean(token());

/* -------------------------------------------------------------- types ---- */

export type Customer = {
  id: string;
  company: string;
  status: string;
  services: string[];
  start: string | null;
  end: string | null;
  dashboardId: string | null;
  /** KC "Portal Sections", or null when nothing is picked (the default set). */
  sections: Section[] | null;
  /** What the signed-in account may see of this client; null: all the client sees. */
  access: AccountAccess | null;
};

export type Project = {
  id: string;
  name: string;
  status: string;
  start: string | null;
  end: string | null;
  parentId: string | null;
  company: string;
};

export type Meeting = {
  id: string;
  name: string;
  status: string;
  date: string | null;
  /** The team gave it a date; without one `date` is the day the row was made. */
  dated: boolean;
  company: string;
  projects: string[];
  /** When its row was made. */
  added: string;
};

export type Resource = {
  id: string;
  name: string;
  status: string;
  due: string | null;
  company: string;
  /** The projects it belongs to, by Notion id ("Project" on the shared databases). */
  projects: string[];
  /** What is asked for, from the row's "Description" text column (any name starting "Desc"). */
  description: string;
  /** The row's database has that column, so the client can write in it. */
  hasText: boolean;
  /** What is on the row's Files column: what the client sent, or the team put there. */
  files: { name: string; url: string }[];
  added: string;
};

/**
 * A file on a deliverable, sorted into how the portal can show it: Google
 * Drive and Docs links get Google's own preview frame, Notion-hosted images
 * and videos play inline, anything else is a link.
 */
export type DeliverableFile = {
  name: string;
  url: string;
  kind: "image" | "video" | "pdf" | "drive" | "folder" | "link";
  /** What to put in an <iframe> (Drive/Docs preview), or the media URL. */
  preview: string | null;
};

export type Deliverable = {
  id: string;
  name: string;
  /** What it is, in the team's words to the client ("Description"). */
  note: string;
  types: string[];
  status: string;
  date: string | null;
  files: DeliverableFile[];
  company: string;
  projects: string[];
  added: string;
};

export type Contract = {
  id: string;
  name: string;
  kind: "contract" | "proposal" | null;
  status: string;
  due: string | null;
  files: { name: string; url: string }[];
};

/** One comment of the client's on a row of theirs (a Notion comment thread), with the team's answers. */
export type EditThread = {
  id: string;
  messages: { fromClient: boolean; text: string; created: string }[];
};

export type InvoiceStatus = "unpaid" | "paid" | "overdue" | "void";

export type Invoice = {
  id: string;
  number: string;
  company: string;
  description: string;
  amount: number | null;
  currency: string;
  issued: string | null;
  due: string | null;
  status: InvoiceStatus;
  /** A Notion-hosted PDF (fresh signed URL) or the Drive link. */
  fileUrl: string | null;
  added: string;
};

export type TicketStatus = "new" | "progress" | "answered" | "closed";

export type Ticket = {
  id: string;
  subject: string;
  message: string;
  reply: string;
  status: TicketStatus;
  created: string;
  /** When its row last changed: the reply's time, once there is one. */
  edited: string;
};

/**
 * One paid creative in the client's content library («مكتبة المحتوى»):
 * a finished video or design KMPN made, from idea to final cut.
 */
/** Where a piece is on its way to the client, idea to final cut. */
export type LibraryStage = "idea" | "script" | "shoot" | "edit" | "design" | "review" | "done" | "paused";

export type LibraryItem = {
  id: string;
  name: string;
  stage: LibraryStage;
  /** The script, the files folder…: links the client can open. */
  links: { label: string; url: string }[];
  /** "YYYY-MM" from the Month select, for grouping and sorting; null when unset. */
  month: string | null;
  /** Running in the client's ads right now. */
  live: boolean;
  format: "video" | "static" | "carousel";
  aspect: string;
  duration: string;
  angle: string;
  platforms: string[];
  /** The final file on Google Drive. */
  url: string | null;
  driveId: string | null;
  /** Every Drive file and folder on the row, in its order. */
  driveIds: string[];
  folderIds: string[];
  /** Pictures on the Notion row itself ("Thumbnails" first); links that end within the hour. */
  pictures: string[];
  /** Whether `format` is written on the row or only assumed: then its files settle it (library-media.ts). */
  formatKnown: boolean;
  /** Notion-hosted cover (short-lived URL), else null: the view falls back to Drive's thumbnail. */
  cover: string | null;
  caption: string;
  company: string;
};

export type PortalData = {
  /** True when the email is listed on at least one customer in Notion. */
  linked: boolean;
  /** Notion did not answer (busy, down), so `linked` is not known: say "try again", never "not found". */
  unread: boolean;
  /** Sections this client may open; the rest show as «قريبًا». */
  open: Section[];
  /** Not given to this account (lib/portal/access.ts): left out of its menu, not «قريبًا». */
  withheld: Section[];
  customers: Customer[];
  projects: Project[];
  deliverables: Deliverable[];
  contracts: Contract[];
  meetings: Meeting[];
  resources: Resource[];
  invoices: Invoice[];
  tickets: Ticket[];
  library: LibraryItem[];
};

const EMPTY: PortalData = {
  linked: false,
  unread: false,
  open: DEFAULT_OPEN,
  withheld: [],
  customers: [],
  projects: [],
  deliverables: [],
  contracts: [],
  meetings: [],
  resources: [],
  invoices: [],
  tickets: [],
  library: [],
};

/* ------------------------------------------------------------ helpers ---- */

type NotionPage = {
  id: string;
  created_time: string;
  last_edited_time?: string;
  parent?: { type: string; data_source_id?: string };
  properties: Record<string, NotionProp>;
};

// Notion's property payloads are wide unions; only the fields read here.
type NotionProp = {
  type?: string;
  title?: { plain_text: string }[];
  rich_text?: { plain_text: string }[];
  select?: { name: string } | null;
  status?: { name: string } | null;
  multi_select?: { name: string }[];
  date?: { start: string; end: string | null } | null;
  number?: number | null;
  url?: string | null;
  email?: string | null;
  created_time?: string;
  relation?: { id: string }[];
  checkbox?: boolean;
  files?: { name?: string; type: string; file?: { url: string }; external?: { url: string } }[];
};

type Block = {
  id: string;
  type: string;
  has_children: boolean;
  child_page?: { title: string };
  child_database?: { title: string };
};

async function notion<T>(path: string, body?: unknown, method?: "PATCH"): Promise<T> {
  // Several sockets can be dead at once, so a read gets more tries. A write
  // keeps two: a lost answer may hide one that went through.
  const redials = body === undefined || path.endsWith("/query") ? 4 : 2;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`https://api.notion.com/v1/${path}`, {
        method: method ?? (body === undefined ? "GET" : "POST"),
        headers: {
          Authorization: `Bearer ${token()}`,
          "Notion-Version": NOTION_VERSION,
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
      });
    } catch (err) {
      // "fetch failed": a dropped connection, typically a socket reused after
      // the function slept. It failed every background refresh of the cache,
      // which then kept serving old data; a second try gets a new connection.
      if (attempt < redials) {
        await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
        continue;
      }
      throw err;
    }
    // Notion allows about 3 requests a second and says how long to wait.
    if (res.status === 429 && attempt < 3) {
      const wait = Math.min(Number(res.headers.get("retry-after")) || 1, 5);
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
      continue;
    }
    if (res.status >= 500 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
      continue;
    }
    if (!res.ok) {
      const message = `Notion ${res.status} on ${path}: ${(await res.text()).slice(0, 200)}`;
      throw Object.assign(new Error(message), { status: res.status });
    }
    return res.json() as Promise<T>;
  }
}

async function query(dataSource: string, body: Record<string, unknown> = {}) {
  const pages: NotionPage[] = [];
  let cursor: string | undefined;
  do {
    const data = await notion<{
      results: NotionPage[];
      has_more: boolean;
      next_cursor: string | null;
    }>(`data_sources/${dataSource}/query`, { ...body, start_cursor: cursor, page_size: 100 });
    pages.push(...data.results);
    cursor = data.has_more && data.next_cursor ? data.next_cursor : undefined;
  } while (cursor);
  return pages;
}

/**
 * A failure that may pass on a retry: a rate limit, a Notion outage or a
 * network error. A missing or unshared database (404, 403) stays missing
 * until someone fixes it in Notion, so it does not count.
 */
function isTransient(err: unknown) {
  const status = (err as { status?: number } | null)?.status;
  return status === undefined || status === 429 || status >= 500;
}

/** Runs one source; a failure there leaves the others standing. */
async function safely<T>(
  label: string,
  fallback: T,
  run: () => Promise<T>,
  onFail?: () => void,
): Promise<T> {
  try {
    return await run();
  } catch (err) {
    console.error(`[portal] ${label}:`, err instanceof Error ? err.message : err);
    if (isTransient(err)) onFail?.();
    return fallback;
  }
}

/**
 * Keeps a complete read in Next's data cache, which every server instance
 * shares, for `seconds`; after that the cached copy is still served at once
 * while a fresh read runs in the background. A read that hit a passing
 * failure is returned to this request but never kept.
 *
 * `maxAgeMs`: if those background refreshes keep failing, the old copy
 * would be served for good (it happened: data stuck for hours). A copy older
 * than this is read again now, under a key of its own, before answering.
 */
async function keepComplete<T>(
  keyParts: string[],
  seconds: number,
  load: () => Promise<{ value: T; complete: boolean }>,
  tags: string[] = ["portal"],
  maxAgeMs?: number,
): Promise<{ value: T; complete: boolean }> {
  // A copy past maxAgeMs starts a refresh of its own and is read again below:
  // one load answers both.
  let running: ReturnType<typeof load> | undefined;
  const once = () => (running ??= load());
  const read = async (parts: string[]) => {
    let partial: { value: T } | null = null;
    const loader = async () => {
      const result = await once();
      if (!result.complete) {
        partial = { value: result.value };
        throw new Error("[portal] incomplete Notion read, not cached");
      }
      return { value: result.value, at: Date.now() };
    };
    // Next keys this cache by the loader's source text as well as the key parts, and
    // the built text changes with every deploy (minified names): each deploy
    // started cold, and the first visitor waited for a full walk of Notion.
    // The key parts already name the data with a version, so pin the text.
    loader.toString = () => "kmpn-portal";
    const cached = unstable_cache(loader, parts, { revalidate: seconds, tags });
    try {
      return { ...(await cached()), complete: true };
    } catch (err) {
      const got = partial as { value: T } | null;
      if (got) return { value: got.value, at: Date.now(), complete: false };
      throw err;
    }
  };
  const hit = await read(keyParts);
  if (maxAgeMs && Date.now() - hit.at > maxAgeMs) {
    const fresh = await read([...keyParts, String(Math.floor(Date.now() / maxAgeMs))]);
    return { value: fresh.value, complete: fresh.complete };
  }
  return { value: hit.value, complete: hit.complete };
}

/** Some property names in these databases end in a space; match trimmed. */
function prop(page: NotionPage, name: string): NotionProp | undefined {
  if (name === "title") return Object.values(page.properties).find((p) => p.type === "title");
  const key = Object.keys(page.properties).find((k) => k.trim() === name);
  return key ? page.properties[key] : undefined;
}

const text = (p?: NotionProp) =>
  (p?.title ?? p?.rich_text ?? [])
    .map((t) => t.plain_text)
    .join("")
    .trim();

const choice = (p?: NotionProp) => p?.select?.name ?? p?.status?.name ?? "";

/** "Thimar - KC" → "Thimar". */
const companyName = (title: string) => title.replace(/\s*-\s*KC\s*$/i, "").trim();

/** KC "Portal Emails": who opens this client's portal, and how much of it (./access.ts). */
const accountsOf = (row: NotionPage) => readAccounts(text(prop(row, "Portal Emails")));

/** The 32-hex Notion id inside a page link, dashed. */
function idFromUrl(url?: string | null) {
  const hex = url?.replace(/-/g, "").match(/[0-9a-f]{32}/i)?.[0];
  return hex
    ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    : null;
}

const hidden = (cat: Category, status: string) =>
  CATEGORIES[cat].hide.includes(status.trim().toLowerCase());

/* ------------------------------------------------------------ customer ---- */

const homeOf = (row: NotionPage): Home => ({ id: row.id, dashboardId: idFromUrl(prop(row, "Dashboard")?.url) });

/** `email`: the account looking, for what it was given; left out for the client's whole portal. */
function toCustomer(row: NotionPage, email?: string): Customer {
  const date = prop(row, "Date")?.date ?? null;
  return {
    id: row.id,
    company: companyName(text(prop(row, "Company"))),
    status: choice(prop(row, "Status")),
    services: (prop(row, "Active Projects")?.multi_select ?? []).map((o) => o.name),
    start: date?.start ?? null,
    end: date?.end ?? null,
    dashboardId: homeOf(row).dashboardId,
    sections: sectionsOf(prop(row, "Portal Sections")),
    access: accountsOf(row).find((a) => a.email === email)?.access ?? null,
  };
}

/**
 * What an account opens: each client's open sections, less what the account
 * was not given. `withheld`: what no client of its gave it, so it would stay
 * closed for it even once the client has it.
 */
function sectionsFor(customers: Customer[]): { open: Section[]; withheld: Section[] } {
  const open = openFor(customers.map((c) => (c.sections ?? DEFAULT_OPEN).filter((s) => grants(c.access, s))));
  const withheld = customers.length ? SECTIONS.filter((s) => !customers.some((c) => grants(c.access, s))) : [];
  return { open, withheld };
}

/** The clients whose `section` this account was given: for what is kept by client id. */
export const customerIdsFor = (data: PortalData, section: Section) =>
  data.customers
    .filter((c) => (section === "reports" ? grantsReports(c.access) : grants(c.access, section)))
    .map((c) => c.id);

/** The clients whose handed-over work (./client-deliveries.ts) this account was given. */
export const deliveryCustomerIds = (data: PortalData) =>
  data.customers.filter((c) => grants(c.access, handedWith(c.sections ?? DEFAULT_OPEN))).map((c) => c.id);

function sectionsOf(p?: NotionProp): Section[] | null {
  const names = new Set((p?.multi_select ?? []).map((o) => o.name.trim().toLowerCase()));
  if (!names.size) return null;
  return SECTIONS.filter((s) => names.has(SECTION_OPTION[s].toLowerCase()));
}

async function customersFor(email: string) {
  const rows = await query(DS.customers, {
    filter: { property: "Portal Emails", rich_text: { contains: email } },
  });
  // `contains` is a substring match, so confirm the exact address.
  return rows.filter((row) => accountsOf(row).some((a) => a.email === email));
}

/** A KC row by its page id, only if it really belongs to KC. */
async function customerById(id: string) {
  const row = await notion<NotionPage>(`pages/${id}`);
  const parent = row.parent?.data_source_id?.replace(/-/g, "");
  return parent === DS.customers.replace(/-/g, "") ? row : null;
}

/* ----------------------------------------------------------- discovery ---- */

type Sources = Record<Category, string[]>;

// The databases under a client's pages rarely change, and walking them costs
// dozens of API calls, so a complete walk is kept for an hour.
const SOURCES_SECONDS = 60 * 60;

/** Where a client's databases are looked for: its KC row and its dashboard page. */
type Home = Pick<Customer, "id" | "dashboardId">;
type Walk = { sources: Sources; complete: boolean };
const homeKey = (home: Home) => `${home.id}:${home.dashboardId ?? ""}`;

/**
 * Below the client's own pages, only these blocks are opened. Opening every
 * text block with children (list items, paragraphs, to-dos) of every sub-page
 * took about 150 calls, and Notion allows about 3 a second: 46 seconds.
 */
const CONTAINERS = new Set([
  "column_list",
  "column",
  "toggle",
  "callout",
  "synced_block",
  "heading_1",
  "heading_2",
  "heading_3",
  "tab",
]);

/** At most this many Notion calls at once during a walk (Notion allows about 3 a second). */
function limiter(max: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  return async <T,>(run: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((resolve) => queue.push(resolve));
    active++;
    try {
      return await run();
    } finally {
      active--;
      queue.shift()?.();
    }
  };
}

type Limit = ReturnType<typeof limiter>;

async function childDatabases(
  pageId: string,
  limit: Limit,
  onError: (err: unknown) => void,
  depth = 0,
  found: { id: string; title: string }[] = [],
) {
  if (depth > 3) return found;
  const inside: Promise<unknown>[] = [];
  let cursor: string | undefined;
  do {
    const res = await limit(() =>
      notion<{ results: Block[]; has_more: boolean; next_cursor: string | null }>(
        `blocks/${pageId}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`,
      ),
    );
    for (const b of res.results) {
      if (b.type === "child_database") {
        found.push({ id: b.id, title: b.child_database?.title ?? "" });
      } else if (b.type === "child_page") {
        if (!NEVER.test(b.child_page?.title ?? "")) {
          inside.push(childDatabases(b.id, limit, onError, depth + 1, found).catch(onError));
        }
      } else if (b.has_children && (depth === 0 || CONTAINERS.has(b.type))) {
        // Same page, look inside: anything on the client's own pages (Ottroja's
        // databases sit in a page under a numbered list item), only layout
        // blocks deeper down, where pages are long notes and docs.
        inside.push(childDatabases(b.id, limit, onError, depth, found).catch(onError));
      }
    }
    cursor = res.has_more && res.next_cursor ? res.next_cursor : undefined;
  } while (cursor);
  await Promise.all(inside);
  return found;
}

/**
 * The databases of an account's clients, by homeKey.
 *
 * Next ignores a kept copy that is read inside another kept read, so a walk
 * made while the client's data was being read ran in full every time: 44 of
 * the 52 calls of a refresh, and one failed call threw the refresh away.
 * remembered() therefore reads this outside the data's own cache.
 *
 * `homes` only says where to look. What an account may see is never taken
 * from here: build() has read the KC rows itself, and walks a client that
 * is not in this map.
 */
async function walksOf(
  key: string,
  homes: () => Promise<{ value: Home[]; complete: boolean }>,
): Promise<Map<string, Walk>> {
  const walks = new Map<string, Walk>();
  try {
    const { value } = await keepComplete(["portal-homes-v1", key], SOURCES_SECONDS, homes, [
      "portal",
      "portal-access",
      "portal-sources",
    ]);
    await Promise.all(value.map(async (home) => walks.set(homeKey(home), await sourcesOf(home))));
  } catch (err) {
    console.error("[portal] walks:", err instanceof Error ? err.message : err);
  }
  return walks;
}

async function sourcesOf(customer: Home): Promise<Walk> {
  const { value, complete } = await keepComplete(
    ["portal-sources-v6", customer.id, customer.dashboardId ?? ""],
    SOURCES_SECONDS,
    () => walkSources(customer),
    ["portal-sources"],
  );
  return { sources: value, complete };
}

async function walkSources(customer: Home): Promise<{ value: Sources; complete: boolean }> {
  const sources: Sources = { deliverables: [], projects: [], meetings: [], resources: [] };
  const roots = [customer.id, customer.dashboardId].filter(Boolean) as string[];
  // Only a full walk is cached: after a failed call (rate limit, outage) the
  // next visit tries again instead of showing empty lists for ten minutes.
  let complete = true;
  const failed = (label: string, err: unknown) => {
    if (isTransient(err)) complete = false;
    console.error(`[portal] ${label}:`, err instanceof Error ? err.message : err);
  };
  const limit = limiter(3);
  // A failed call marks the walk incomplete (so it is not kept) but keeps
  // what the other calls found, instead of dropping the whole page.
  const found = await Promise.all(
    roots.map(async (root) => {
      const dbs: { id: string; title: string }[] = [];
      const onError = (err: unknown) => failed(`walk ${root}`, err);
      await childDatabases(root, limit, onError, 0, dbs).catch(onError);
      return dbs;
    }),
  );
  await Promise.all(
    found.flat().map(async (db) => {
      const cat = categoryOf(db.title);
      if (!cat) return;
      try {
        const info = await limit(() =>
          notion<{ data_sources?: { id: string; name: string }[] }>(`databases/${db.id}`),
        );
        for (const ds of info.data_sources ?? []) {
          if (!sources[cat].includes(ds.id)) sources[cat].push(ds.id);
        }
      } catch (err) {
        failed(`database ${db.id}`, err);
      }
    }),
  );
  return { value: sources, complete };
}

/* ---------------------------------------------------------------- read ---- */

/**
 * Rows of the shared projects database start with the client's initials
 * ("OT - Discovery"), for the team's lists; the client reads the name without
 * them. Only the initials most of the rows carry are taken off, so a project
 * that is really called "UX - Audit" keeps its name.
 */
function withoutInitials(names: string[]): (name: string) => string {
  const count = new Map<string, number>();
  for (const name of names) {
    const initials = name.match(/^[A-Z]{2} - /)?.[0];
    if (initials) count.set(initials, (count.get(initials) ?? 0) + 1);
  }
  const common = [...count].find(([, n]) => n > names.length / 2)?.[0];
  return (name) => (common && name.startsWith(common) ? name.slice(common.length).trim() : name);
}

/** The projects a row belongs to ("Project", a relation). */
const projectsOf = (row: NotionPage) => (prop(row, "Project")?.relation ?? []).map((r) => r.id);

function toProjects(rows: NotionPage[], company: string): Project[] {
  const nameOf = withoutInitials(rows.map((row) => text(prop(row, "title"))));
  return rows
    .map((row) => {
      const dates = prop(row, "Dates")?.date ?? null;
      return {
        id: row.id,
        name: nameOf(text(prop(row, "title"))),
        status: choice(prop(row, "Status")),
        start: dates?.start ?? null,
        end: dates?.end ?? null,
        parentId: prop(row, "Parent project")?.relation?.[0]?.id ?? null,
        company,
      };
    })
    .filter((p) => p.name && !hidden("projects", p.status));
}

function toMeetings(rows: NotionPage[], company: string): Meeting[] {
  return rows
    .map((row) => ({
      id: row.id,
      name: text(prop(row, "title")),
      status: choice(prop(row, "Status")),
      date: prop(row, "Meeting Date")?.date?.start ?? row.created_time,
      dated: Boolean(prop(row, "Meeting Date")?.date),
      company,
      projects: projectsOf(row),
      added: row.created_time,
    }))
    .filter((m) => m.name && !hidden("meetings", m.status))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/* ------------------------------------------------------- meeting notes ---- */

/** Text with the only marks kept: no link targets, no colours. */
export type NoteText = { text: string; bold?: boolean; italic?: boolean }[];

/** One block of a meeting's page, as text, with what is nested under it. */
export type NoteBlock = {
  kind: "p" | "h" | "quote" | "li" | "ol" | "todo" | "table" | "hr";
  text: NoteText;
  /** A heading's level, 1 to 4. */
  level?: number;
  checked?: boolean;
  /** A table's rows of cells. */
  rows?: NoteText[][];
  children: NoteBlock[];
};

type RichText = { plain_text: string; annotations?: { bold?: boolean; italic?: boolean } };
type BodyBlock = { id: string; type: string; has_children: boolean };
type BlockBody = { rich_text?: RichText[]; checked?: boolean; is_toggleable?: boolean; cells?: RichText[][] };

const bodyOf = (b: BodyBlock) => (b as unknown as Record<string, BlockBody | undefined>)[b.type] ?? {};
const plainOf = (b: BodyBlock) =>
  (bodyOf(b).rich_text ?? [])
    .map((t) => t.plain_text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
const marks = (rich: RichText[] = []): NoteText =>
  rich
    .filter((t) => t.plain_text)
    .map((t) => ({
      text: t.plain_text,
      ...(t.annotations?.bold ? { bold: true } : {}),
      ...(t.annotations?.italic ? { italic: true } : {}),
    }));

const headingLevel = (b: BodyBlock) => Number(b.type.match(/^heading_(\d)$/)?.[1] ?? 0);

/** The blocks whose text reaches the client; any other type stays in Notion. */
const KIND: Record<string, NoteBlock["kind"]> = {
  paragraph: "p",
  bulleted_list_item: "li",
  numbered_list_item: "ol",
  to_do: "todo",
  quote: "quote",
  callout: "quote",
  toggle: "p",
  heading_1: "h",
  heading_2: "h",
  heading_3: "h",
  heading_4: "h",
  divider: "hr",
};

/** Layout: the text inside is kept, the box is not. */
const LAYOUT = new Set(["column_list", "column", "synced_block"]);

/**
 * Leaves out the transcript: a toggle or toggle heading named so, a heading
 * named so with what follows it up to the next heading of its level, and
 * timestamped lines ("[00:01] …").
 */
function withoutTranscript(blocks: BodyBlock[]) {
  const kept: BodyBlock[] = [];
  let under = 0; // inside a transcript heading of this level
  for (const b of blocks) {
    const level = headingLevel(b);
    if (under && !(level && level <= under)) continue;
    under = 0;
    const text = plainOf(b);
    if ((level || b.type === "toggle") && MEETING_SKIP.test(text)) {
      if (level && !bodyOf(b).is_toggleable) under = level;
      continue;
    }
    if (MEETING_TRANSCRIPT_LINE.test(text)) continue;
    kept.push(b);
  }
  return kept;
}

/** No divider at the start or end, nor two in a row. */
function tidyRules(blocks: NoteBlock[]) {
  const out = blocks.filter((b, i) => b.kind !== "hr" || (i > 0 && blocks[i - 1].kind !== "hr"));
  while (out[0]?.kind === "hr") out.shift();
  while (out[out.length - 1]?.kind === "hr") out.pop();
  return out;
}

/**
 * An open meeting's page as the team wrote it, text only (see MEETING_OPEN
 * in ./layer.ts): files, images, embeds, sub-pages, the transcript and any
 * line that mentions a password stay in Notion.
 */
async function readMeetingNotes(pageId: string): Promise<NoteBlock[]> {
  // Two calls at a time: a long page opens one call per nested list.
  const limit = limiter(2);
  const childrenOf = async (id: string) => {
    const all: BodyBlock[] = [];
    let cursor: string | undefined;
    do {
      const res = await limit(() =>
        notion<{ results: BodyBlock[]; has_more: boolean; next_cursor: string | null }>(
          `blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`,
        ),
      );
      all.push(...res.results);
      cursor = res.has_more && res.next_cursor ? res.next_cursor : undefined;
    } while (cursor);
    return all;
  };

  const toNotes = async (blocks: BodyBlock[], depth: number): Promise<NoteBlock[]> => {
    const out = await Promise.all(
      withoutTranscript(blocks).map(async (b): Promise<NoteBlock[]> => {
        if (MEETING_SECRET.test(plainOf(b))) return [];
        const kind = KIND[b.type];
        const layout = LAYOUT.has(b.type);
        // Files, images, videos, embeds, bookmarks, sub-pages, … are never opened.
        if (!kind && !layout && b.type !== "table") return [];
        if (kind === "hr") return [{ kind, text: [], children: [] }];
        const inside = b.has_children && depth < 5 ? await childrenOf(b.id) : [];
        if (b.type === "table") {
          const rows = inside
            .map((row) => (bodyOf(row).cells ?? []).map((cell) => marks(cell)))
            .filter((cells) => !MEETING_SECRET.test(cells.flat().map((t) => t.text).join(" ")));
          return rows.length ? [{ kind: "table", text: [], rows, children: [] }] : [];
        }
        if (layout) return toNotes(inside, depth + 1);
        const text = marks(bodyOf(b).rich_text);
        const children = tidyRules(await toNotes(inside, depth + 1));
        if (!text.some((t) => t.text.trim()) && !children.length) return [];
        return [
          {
            kind,
            text,
            ...(kind === "h" ? { level: headingLevel(b) } : {}),
            ...(kind === "todo" ? { checked: Boolean(bodyOf(b).checked) } : {}),
            children,
          },
        ];
      }),
    );
    return out.flat();
  };
  return tidyRules(await toNotes(await childrenOf(pageId), 0));
}

/**
 * Notes are signed off before a meeting opens, so they change rarely: kept
 * fifteen minutes (a long page costs dozens of Notion calls).
 */
const NOTES_SECONDS = 15 * 60;
const NOTES_MAX_AGE_MS = 60 * 60 * 1000;

/**
 * One of the client's own meetings that opens (its notes are signed off,
 * see meetingOpens in ./layer.ts), by its id with or without dashes.
 */
export function meetingOf(data: PortalData, id: string): Meeting | null {
  const want = id.replace(/-/g, "").toLowerCase();
  return (
    data.meetings.find((m) => m.id.replace(/-/g, "").toLowerCase() === want && meetingOpens(m.status)) ?? null
  );
}

/**
 * A meeting's page as text, or null when Notion could not be read. Pass
 * only a meeting from meetingOf: this reads any page the token can open.
 */
export async function getMeetingNotes(meeting: Meeting): Promise<NoteBlock[] | null> {
  if (!isNotionConfigured()) return null;
  if (!meetingOpens(meeting.status)) return [];
  try {
    const { value } = await keepComplete(
      ["portal-meeting-notes-v3", meeting.id.replace(/-/g, "")],
      NOTES_SECONDS,
      async () => ({ value: await readMeetingNotes(meeting.id), complete: true }),
      ["portal", "portal-meetings"],
      NOTES_MAX_AGE_MS,
    );
    return value;
  } catch (err) {
    console.error(`[portal] meeting ${meeting.id}:`, err instanceof Error ? err.message : err);
    return null;
  }
}

/** A resource's text column: "Description", "Descripton", "Description "… */
const textKeyOf = (row: NotionPage) =>
  Object.keys(row.properties).find((k) => row.properties[k].type === "rich_text" && /^desc/i.test(k.trim()));

/** A resource's files column; of two ("File" and "Files"), the one with something on it. */
function filesKeyOf(row: NotionPage) {
  const keys = Object.keys(row.properties).filter((k) => row.properties[k].type === "files");
  return keys.find((k) => row.properties[k].files?.length) ?? keys[0];
}

function toResources(rows: NotionPage[], company: string): Resource[] {
  return rows
    .map((row) => {
      const textKey = textKeyOf(row);
      const filesKey = filesKeyOf(row);
      return {
        id: row.id,
        name: text(prop(row, "title")),
        status: choice(prop(row, "Status")),
        due: prop(row, "Due Date")?.date?.start ?? null,
        company,
        projects: projectsOf(row),
        description: textKey ? text(row.properties[textKey]) : "",
        hasText: Boolean(textKey),
        files: filesKey ? filesOf(row.properties[filesKey]) : [],
        added: row.created_time,
      };
    })
    .filter((r) => r.name && !hidden("resources", r.status));
}

/* -------------------------------------------------------- deliverables ---- */

const IMAGE = /\.(png|jpe?g|webp|gif|avif|svg)(\?|$)/i;
const VIDEO = /\.(mp4|mov|webm|m4v)(\?|$)/i;
const PDF = /\.pdf(\?|$)/i;

/** Sorts a Files-property entry into how the portal shows it. */
function toFile(name: string, url: string): DeliverableFile {
  const label = name || url;
  const driveFile = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{10,})/);
  if (driveFile) return { name: label, url, kind: "drive", preview: `https://drive.google.com/file/d/${driveFile[1]}/preview` };
  const folder = url.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,})/);
  if (folder) return { name: label, url, kind: "folder", preview: `https://drive.google.com/embeddedfolderview?id=${folder[1]}#grid` };
  const doc = url.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([\w-]{10,})/);
  if (doc) return { name: label, url, kind: "drive", preview: `https://docs.google.com/${doc[1]}/d/${doc[2]}/preview` };
  const probe = `${name} ${url.split("?")[0]}`;
  if (IMAGE.test(probe)) return { name: label, url, kind: "image", preview: url };
  if (VIDEO.test(probe)) return { name: label, url, kind: "video", preview: url };
  if (PDF.test(probe)) return { name: label, url, kind: "pdf", preview: null };
  return { name: label, url, kind: "link", preview: null };
}

const filesOf = (p?: NotionProp) =>
  (p?.files ?? [])
    .map((f) => ({ name: f.name ?? "", url: f.file?.url ?? f.external?.url ?? "" }))
    .filter((f) => f.url);

/** Every row of these databases, found under the client's own pages. */
const ownRows = async (ids: string[]) => (await Promise.all(ids.map((id) => query(id)))).flat();

/** One client's rows of a database shared by every client, without those ticked "Hide from Portal". */
const sharedRows = (dataSource: string, customerId: string) =>
  query(dataSource, {
    filter: {
      and: [
        { property: "Client", relation: { contains: customerId } },
        { property: "Hide from Portal", checkbox: { equals: false } },
      ],
    },
  });

function toDeliverables(rows: NotionPage[], company: string): Deliverable[] {
  return rows
    .map((row) => ({
      id: row.id,
      name: text(prop(row, "title")),
      note: text(prop(row, "Description")),
      types: (prop(row, "Type")?.multi_select ?? []).map((o) => o.name),
      status: choice(prop(row, "Status")),
      date: prop(row, "Delivery Date")?.date?.start ?? null,
      files: filesOf(prop(row, "Files")).map((f) => toFile(f.name, f.url)),
      company,
      projects: projectsOf(row),
      added: row.created_time,
    }))
    .filter((d) => d.name && !hidden("deliverables", d.status))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/* ----------------------------------------------------------- contracts ---- */

async function readContracts(customers: Customer[]): Promise<Contract[]> {
  if (!DS.contracts || customers.length === 0) return [];
  const rows = await query(DS.contracts, {
    filter: {
      and: [
        { property: "Portal", checkbox: { equals: true } },
        { or: customers.map((c) => ({ property: "Customer", relation: { contains: c.id } })) },
      ],
    },
    sorts: [{ timestamp: "created_time", direction: "descending" }],
  });
  return rows.map((row) => {
    const kind = choice(prop(row, "Portal Type")).toLowerCase();
    return {
      id: row.id,
      name: text(prop(row, "Task name")),
      kind: kind === "contract" || kind === "proposal" ? kind : null,
      status: choice(prop(row, "Status")),
      due: prop(row, "Due date")?.date?.start ?? null,
      files: filesOf(prop(row, "Files & media")).map((f) => ({ name: f.name || "الملف", url: f.url })),
    };
  });
}

const INVOICE_STATUS: Record<string, InvoiceStatus> = {
  Unpaid: "unpaid",
  Paid: "paid",
  Overdue: "overdue",
  Void: "void",
};

const TICKET_STATUS: Record<string, TicketStatus> = {
  New: "new",
  "In progress": "progress",
  Answered: "answered",
  Closed: "closed",
};

async function readInvoices(customers: Customer[]): Promise<Invoice[]> {
  if (!DS.invoices || customers.length === 0) return [];
  const names = new Map(customers.map((c) => [c.id, c.company]));
  const rows = await query(DS.invoices, {
    filter: {
      and: [
        { or: customers.map((c) => ({ property: "Customer", relation: { contains: c.id } })) },
        { property: "Status", select: { does_not_equal: "Draft" } },
        { property: "Status", select: { is_not_empty: true } },
      ],
    },
    sorts: [{ property: "Issued", direction: "descending" }],
  });
  return rows.map((row) => {
    const file = prop(row, "PDF")?.files?.[0];
    const customerId = prop(row, "Customer")?.relation?.[0]?.id ?? "";
    return {
      id: row.id,
      number: text(prop(row, "Invoice")),
      company: names.get(customerId) ?? "",
      description: text(prop(row, "Description")),
      amount: prop(row, "Amount")?.number ?? null,
      currency: choice(prop(row, "Currency")) || "EGP",
      issued: prop(row, "Issued")?.date?.start ?? null,
      due: prop(row, "Due")?.date?.start ?? null,
      status: INVOICE_STATUS[choice(prop(row, "Status"))] ?? "unpaid",
      fileUrl: file?.file?.url ?? file?.external?.url ?? prop(row, "Link")?.url ?? null,
      added: row.created_time,
    };
  });
}

/* ---------------------------------------------------- content library ---- */

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  يناير: 1, فبراير: 2, مارس: 3, أبريل: 4, ابريل: 4, مايو: 5, يونيو: 6, يوليو: 7, أغسطس: 8, اغسطس: 8,
  سبتمبر: 9, أكتوبر: 10, اكتوبر: 10, نوفمبر: 11, ديسمبر: 12,
};

/** "October 2026", "Oct 2026", "أكتوبر 2026" or "2026-10" → "2026-10". */
function monthKey(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  const iso = s.match(/^(\d{4})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}`;
  const year = s.match(/\d{4}/)?.[0];
  const word = s.replace(/\d+/g, "").trim();
  const month = MONTHS[word] ?? MONTHS[word.slice(0, 3)];
  return year && month ? `${year}-${String(month).padStart(2, "0")}` : null;
}

const DRIVE_FILE = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{10,})/;

const DRIVE_FOLDER = /drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,})/;
const IMAGE_FILE = /\.(png|jpe?g|webp|gif|avif)(\?|$)/i;

/**
 * A library row's own pictures: its "Cover" or "Thumbnails", then any image
 * among its files. Notion's links end within the hour; the data they are in
 * is never older than two minutes (DATA_MAX_AGE_MS).
 */
function picturesOf(row: NotionPage): string[] {
  const shown = [...filesOf(prop(row, "Cover")), ...filesOf(prop(row, "Thumbnails"))];
  const files = ["Delivery", "Creatives", "Files & media"].flatMap((name) => filesOf(prop(row, name)));
  const images = files.filter((f) => IMAGE_FILE.test(f.name) || IMAGE_FILE.test(f.url.split("?")[0]));
  return [...new Set([...shown, ...images].map((f) => f.url))];
}

const FORMAT: Record<string, LibraryItem["format"]> = { video: "video", static: "static", carousel: "carousel" };

async function readLibrary(customers: Customer[]): Promise<LibraryItem[]> {
  if (!DS.library || customers.length === 0) return [];
  const names = new Map(customers.map((c) => [c.id.replace(/-/g, ""), c.company]));
  const rows = await query(DS.library, {
    filter: {
      and: [
        { or: customers.map((c) => ({ property: "Customer", relation: { contains: c.id } })) },
        { property: "Status", select: { does_not_equal: "In Production" } },
        { property: "Status", select: { is_not_empty: true } },
      ],
    },
    sorts: [{ timestamp: "created_time", direction: "ascending" }],
  });
  return rows
    .map((row) => {
      const url = prop(row, "Drive Link")?.url ?? null;
      const customerId = (prop(row, "Customer")?.relation?.[0]?.id ?? "").replace(/-/g, "");
      return {
        id: row.id,
        name: text(prop(row, "Name")),
        stage: "done" as const,
        links: [],
        month: monthKey(choice(prop(row, "Month"))),
        live: choice(prop(row, "Status")).toLowerCase() === "live",
        format: FORMAT[choice(prop(row, "Format")).toLowerCase()] ?? "video",
        aspect: choice(prop(row, "Aspect")),
        duration: text(prop(row, "Duration")),
        angle: text(prop(row, "Angle")),
        platforms: (prop(row, "Platform")?.multi_select ?? []).map((o) => o.name),
        url,
        driveId: url?.match(DRIVE_FILE)?.[1] ?? null,
        driveIds: url?.match(DRIVE_FILE)?.slice(1, 2) ?? [],
        folderIds: url?.match(DRIVE_FOLDER)?.slice(1, 2) ?? [],
        pictures: picturesOf(row),
        formatKnown: Boolean(FORMAT[choice(prop(row, "Format")).toLowerCase()]),
        cover: picturesOf(row)[0] ?? null,
        caption: text(prop(row, "Caption")),
        company: names.get(customerId) ?? "",
      } satisfies LibraryItem;
    })
    .filter((item) => item.name)
    // Newest month first; within a month, in the order the team added them.
    .sort((a, b) => (b.month ?? "").localeCompare(a.month ?? ""));
}

/** Copywrite -Tasks "Status" → the stage the client reads. Archived rows are not read. */
const COPY_STAGE: Record<string, LibraryStage> = {
  backlog: "idea",
  ideation: "idea",
  "in scriptwriting": "script",
  "in copywriting": "script",
  "rf shooting": "shoot",
  "rf video editing": "edit",
  "in video editing": "edit",
  "rf design": "design",
  "in design": "design",
  "ready for revision": "review",
  delivered: "done",
  published: "done",
  paused: "paused",
};

/** The Copywrite "Brand" option spelled differently from the KC company. */
const BRAND_ALIASES: Record<string, string[]> = { ottroga: ["ottroja"] };

/** "Bader - بادر" → ["bader - بادر", "bader"], plus any alias. */
function brandsOf(company: string): string[] {
  const full = company.trim().toLowerCase();
  const head = company.split(/\s+[-–—]\s+/)[0].trim().toLowerCase();
  return [...new Set([full, head, ...(BRAND_ALIASES[head] ?? [])])];
}

/** What a link is, for its button. */
function linkLabel(url: string): string {
  if (/docs\.google\.com\/document/.test(url)) return "السكريبت";
  if (/docs\.google\.com\/spreadsheets/.test(url)) return "الشيت";
  if (/docs\.google\.com\/presentation/.test(url)) return "العرض";
  if (/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders/.test(url)) return "فولدر الملفات";
  if (DRIVE_FILE.test(url)) return "الملف على درايف";
  return "رابط";
}

/** Copywrite -Tasks "Format": what the piece is. "GIF" moves, so it plays as a video does. */
const COPY_FORMAT: Record<string, LibraryItem["format"]> = {
  visuals: "static",
  "ai video": "video",
  "re-editing": "video",
  video: "video",
  ugc: "video",
  gif: "video",
};

/** Rows without a "Format" often say it in their name ("Static Visuals - Batch 1"). */
const STATIC_NAME = /\b(statics?|visuals?)\b|ستاتيك|تصميم|فيجوال/i;
const VIDEO_NAME = /\b(videos?|reels?)\b|فيديو|ريلز/i;

function copyFormat(row: NotionPage, stage: LibraryStage, name: string): LibraryItem["format"] | null {
  const written = (prop(row, "Format")?.multi_select ?? []).map((o) => COPY_FORMAT[o.name.trim().toLowerCase()]).filter(Boolean);
  if (written.length) return written.includes("video") ? "video" : written[0];
  if (STATIC_NAME.test(name)) return "static";
  if (VIDEO_NAME.test(name)) return "video";
  return stage === "design" ? "static" : null;
}

async function readCopywrite(customers: Customer[]): Promise<LibraryItem[]> {
  if (!DS.copywrite || customers.length === 0) return [];
  const companyOf = new Map<string, string>();
  for (const c of customers) for (const b of brandsOf(c.company)) companyOf.set(b, c.company);
  // Every brand's flagged rows (a few dozen), matched to this client's brand here:
  // a select filter on an option that does not exist would fail the whole query.
  const rows = await query(DS.copywrite, {
    filter: {
      and: [
        { property: "Client Dashboard", select: { equals: "Yes" } },
        { property: "Status", status: { does_not_equal: "Archived" } },
      ],
    },
    sorts: [{ timestamp: "created_time", direction: "ascending" }],
  });
  return rows
    .flatMap((row) => {
      const company = companyOf.get(choice(prop(row, "Brand")).trim().toLowerCase());
      // A row with sub-tasks is a batch ("October Copywrite"); its pieces are the rows.
      if (!company || (prop(row, "Sub-tasks")?.relation ?? []).length) return [];
      const status = choice(prop(row, "Status")).trim().toLowerCase();
      const stage = COPY_STAGE[status] ?? "idea";
      const files = [
        ...filesOf(prop(row, "Delivery")),
        ...filesOf(prop(row, "Creatives")),
        ...filesOf(prop(row, "Files & media")),
      ];
      const pictures = picturesOf(row);
      const name = text(prop(row, "Task name"));
      const format = copyFormat(row, stage, name);
      const driveFile = files.find((f) => DRIVE_FILE.test(f.url));
      const links = files
        .filter((f) => !IMAGE_FILE.test(f.url.split("?")[0]))
        .map((f) => ({ label: linkLabel(f.url), url: f.url }));
      const when =
        prop(row, "Publish Date")?.date?.start ??
        prop(row, "Completed on")?.date?.start ??
        prop(row, "Due")?.date?.start ??
        row.created_time;
      const item: LibraryItem = {
        id: row.id,
        name,
        stage,
        links: links.filter((l, i) => links.findIndex((x) => x.url === l.url) === i),
        month: when ? monthKey(when) : null,
        live: status === "published",
        format: format ?? "video",
        formatKnown: format !== null,
        aspect: "",
        duration: "",
        angle: "",
        platforms: [],
        url: driveFile?.url ?? null,
        driveId: driveFile?.url.match(DRIVE_FILE)?.[1] ?? null,
        driveIds: [...new Set(files.flatMap((f) => f.url.match(DRIVE_FILE)?.[1] ?? []))],
        folderIds: [...new Set(files.flatMap((f) => f.url.match(DRIVE_FOLDER)?.[1] ?? []))],
        pictures,
        cover: pictures[0] ?? null,
        caption: "",
        company,
      };
      return item.name ? [item] : [];
    })
    .sort((a, b) => (b.month ?? "").localeCompare(a.month ?? ""));
}

async function readTickets(filter: Record<string, unknown>): Promise<Ticket[]> {
  if (!DS.tickets) return [];
  const rows = await query(DS.tickets, {
    filter,
    sorts: [{ timestamp: "created_time", direction: "descending" }],
  });
  // Comments on deliverables are tickets too ("تعليق على «…»"); they show
  // under their deliverable in «التسليمات», not in «الدعم الفني».
  return rows
    .filter((row) => !text(prop(row, "Subject")).startsWith("تعليق على «"))
    .map((row) => ({
      id: row.id,
      subject: text(prop(row, "Subject")),
      message: text(prop(row, "Message")),
      reply: text(prop(row, "Reply")),
      status: TICKET_STATUS[choice(prop(row, "Status"))] ?? "new",
      created: row.created_time,
      edited: row.last_edited_time ?? row.created_time,
    }));
}

/**
 * The content library of these customers. One that gave this account only
 * some deliverables is read on its own, so its list never touches another's.
 */
async function givenPieces(read: (customers: Customer[]) => Promise<LibraryItem[]>, customers: Customer[]) {
  const limited = customers.filter((c) => c.access?.deliverables);
  const found = await Promise.all([
    read(customers.filter((c) => !limited.includes(c))),
    ...limited.map(async (c) => onlyPicked(await read([c]), c.access?.deliverables, (item) => resourceKey(item.id))),
  ]);
  return found.flat();
}

/**
 * Reads everything for these customers. `complete` is false when any source
 * failed (rate limit, outage), so the caller knows not to keep the result.
 */
async function build(
  customers: Customer[],
  ticketFilter: Record<string, unknown> | null,
  walks: Promise<Map<string, Walk>>,
) {
  let complete = true;
  const fail = () => {
    complete = false;
  };
  const { open, withheld } = sectionsFor(customers);
  const closed = (s: Section) => !open.includes(s);
  // Of several clients, only those that gave this account the section.
  const given = (s: Section) => customers.filter((c) => grants(c.access, s));
  // The client's own databases and the shared ones are read side by side:
  // neither needs the other, and waiting cost up to a second.
  const perCustomerRead = Promise.all(
    customers.map(async (c) => {
      const walk = (await walks).get(homeKey(c)) ?? (await sourcesOf(c));
      if (!walk.complete) fail();
      const src = walk.sources;
      const shut = (s: Section) => closed(s) || !grants(c.access, s);
      // A section closed for this client, or not given to this account, is not read at all.
      const [projects, deliverables, meetings, resources] = await Promise.all([
        shut("projects")
          ? Promise.resolve([] as Project[])
          : safely(
              `projects ${c.company}`,
              [],
              () => (SHARED_PROJECTS.has(c.id) ? sharedRows(DS.projects, c.id) : ownRows(src.projects)),
              fail,
            ).then((rows) => toProjects(rows, c.company)),
        shut("deliverables")
          ? Promise.resolve([] as Deliverable[])
          : Promise.all([
              safely(`deliverables ${c.company}`, [], () => ownRows(src.deliverables), fail),
              safely(`client deliverables ${c.company}`, [], () => sharedRows(DS.deliverables, c.id), fail),
            ]).then((found) => toDeliverables(found.flat(), c.company)),
        shut("meetings")
          ? Promise.resolve([] as Meeting[])
          : safely(
              `meetings ${c.company}`,
              [],
              () => (SHARED_MEETINGS.has(c.id) ? sharedRows(DS.meetings, c.id) : ownRows(src.meetings)),
              fail,
            ).then((rows) => toMeetings(rows, c.company)),
        shut("resources")
          ? Promise.resolve([] as Resource[])
          : safely(
              `resources ${c.company}`,
              [],
              () => (SHARED_RESOURCES.has(c.id) ? sharedRows(DS.resources, c.id) : ownRows(src.resources)),
              fail,
            ).then((rows) => toResources(rows, c.company)),
      ]);
      return {
        projects,
        deliverables: onlyPicked(deliverables, c.access?.deliverables, (d) => resourceKey(d.id)),
        meetings,
        resources: onlyPicked(resources, c.access?.resources, (r) => resourceKey(r.id)),
      };
    }),
  );
  const sharedRead = Promise.all([
    closed("invoices") ? Promise.resolve([] as Invoice[]) : safely("invoices", [], () => readInvoices(given("invoices")), fail),
    closed("contracts")
      ? Promise.resolve([] as Contract[])
      : safely("contracts", [], () => readContracts(given("contracts")), fail),
    ticketFilter && !closed("support")
      ? safely("tickets", [], () => readTickets(ticketFilter), fail)
      : Promise.resolve([] as Ticket[]),
    // The content library lives under «التسليمات».
    closed("deliverables")
      ? Promise.resolve([] as LibraryItem[])
      : safely("library", [], () => givenPieces(readLibrary, given("deliverables")), fail),
    closed("deliverables")
      ? Promise.resolve([] as LibraryItem[])
      : safely("copywrite", [], () => givenPieces(readCopywrite, given("deliverables")), fail),
  ]);
  const [perCustomer, [invoices, contracts, tickets, library, copywrite]] = await Promise.all([
    perCustomerRead,
    sharedRead,
  ]);
  const data = {
    linked: customers.length > 0,
    unread: false,
    open,
    withheld,
    customers,
    projects: perCustomer.flatMap((x) => x.projects),
    deliverables: perCustomer.flatMap((x) => x.deliverables),
    contracts,
    meetings: perCustomer.flatMap((x) => x.meetings),
    resources: perCustomer.flatMap((x) => x.resources),
    invoices,
    tickets,
    // Newest month first; a stable sort keeps each source's order within a month.
    library: [...library, ...copywrite].sort((a, b) => (b.month ?? "").localeCompare(a.month ?? "")),
  } satisfies PortalData;
  return { data, complete };
}

/*
 * Every portal page needs the same Notion data, and Notion allows only about
 * three requests a second. So one client's data is kept for a minute (see
 * keepComplete), and requests that arrive while it is being read wait for
 * that read instead of starting their own.
 */
const DATA_SECONDS = 60;

/** No client ever sees data older than this, even if background refreshes fail. */
const DATA_MAX_AGE_MS = 2 * 60 * 1000;
const inflight = new Map<string, Promise<PortalData>>();

/**
 * `homes`: where this key's clients keep their databases (see walksOf).
 * `load` gets the databases found there.
 */
function remembered(
  key: string,
  homes: () => Promise<{ value: Home[]; complete: boolean }>,
  load: (walks: Promise<Map<string, Walk>>) => Promise<{ data: PortalData; complete: boolean }>,
): Promise<PortalData> {
  const running = inflight.get(key);
  if (running) return running;
  // Only a read that goes to Notion needs the walks, and it must start them
  // from out here, where Next still uses their kept copies.
  const outside = AsyncLocalStorage.snapshot();
  let walks: ReturnType<typeof walksOf> | undefined;
  const read = keepComplete(
    ["portal-data-v19", key],
    DATA_SECONDS,
    async () => {
      walks ??= outside(() => walksOf(key, homes));
      const { data, complete } = await load(walks);
      return { value: data, complete };
    },
    ["portal", "portal-data"],
    DATA_MAX_AGE_MS,
  )
    .then(async (r) => {
      // Kept copies answer in milliseconds. Waiting for them lets a walk that
      // is due start before the page ends: Next finishes only that work.
      if (walks) await Promise.race([walks, new Promise((resolve) => setTimeout(resolve, 250))]);
      return r.value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, read);
  return read;
}

export type PortalAccess = { linked: boolean; open: Section[]; withheld: Section[] };

/**
 * Which sections a client may open: one query on KC, kept for a minute like
 * the data (never for an address not linked yet). The menu and the page
 * guards use it, so a closed section costs no further Notion calls.
 */
export async function getPortalAccess(email: string): Promise<PortalAccess> {
  if (!isNotionConfigured() || !email) return { linked: false, open: DEFAULT_OPEN, withheld: [] };
  const address = email.toLowerCase();
  const { value } = await keepComplete(
    ["portal-access-v3", address],
    DATA_SECONDS,
    async () => {
      let found = true;
      const rows = await safely("customers", [], () => customersFor(address), () => {
        found = false;
      });
      const customers = rows.map((row) => toCustomer(row, address));
      return {
        value: { linked: customers.length > 0, ...sectionsFor(customers) },
        complete: found && customers.length > 0,
      };
    },
    ["portal", "portal-access"],
    DATA_MAX_AGE_MS,
  );
  return value;
}

/**
 * Everything the portal shows for one client. `email` must be a confirmed
 * address; the caller checks that.
 */
export async function getPortalData(email: string): Promise<PortalData> {
  if (!isNotionConfigured() || !email) return EMPTY;
  const address = email.toLowerCase();
  const homes = async () => {
    const value = (await customersFor(address)).map((row) => homeOf(row));
    return { value, complete: value.length > 0 };
  };
  return remembered(`email:${address}`, homes, async (walks) => {
    let found = true;
    const rows = await safely("customers", [], () => customersFor(address), () => {
      found = false;
    });
    const result = await build(
      rows.map((row) => toCustomer(row, address)),
      { property: "Email", email: { equals: address } },
      walks,
    );
    // An address not linked to any client yet is never kept, so a client the
    // team links in Notion sees their data on the very next visit.
    return {
      data: found ? result.data : { ...result.data, unread: true },
      complete: found && result.complete && rows.length > 0,
    };
  });
}

/**
 * What one KC customer sees: for the director's "view as client" page
 * (/admin/view/<id>) and the team's local preview (app/preview). Kept for a
 * minute like a client's own data, so moving between its tabs answers at
 * once; the director's changes clear it ("portal-data").
 */
export async function getPortalDataForCustomer(id: string): Promise<PortalData> {
  if (!isNotionConfigured()) return EMPTY;
  const homes = async () => {
    const row = await customerById(id);
    return { value: row ? [homeOf(row)] : [], complete: Boolean(row) };
  };
  return remembered(`customer:${id.replace(/-/g, "")}`, homes, async (walks) => {
    let found = true;
    const row = await safely("customer", null, () => customerById(id), () => {
      found = false;
    });
    if (!row) return { data: { ...EMPTY, unread: !found }, complete: false };
    const result = await build([toCustomer(row)], { property: "Customer", relation: { contains: row.id } }, walks);
    return { data: result.data, complete: found && result.complete };
  });
}

/** KC customers with a Dashboard link — for the local preview's index. */
export async function listPreviewCustomers() {
  if (!isNotionConfigured()) return [];
  const rows = await safely("preview list", [], () =>
    query(DS.customers, { filter: { property: "Dashboard", url: { is_not_empty: true } } }),
  );
  return rows.map((row) => ({
    id: row.id,
    company: companyName(text(prop(row, "Company"))),
    portalEmails: accountsOf(row).length > 0,
  }));
}

/* --------------------------------------------------------------- write ---- */

const rich = (value: string) => ({
  rich_text: value ? [{ type: "text", text: { content: value.slice(0, 2000) } }] : [],
});

export async function createTicket(input: {
  email: string;
  name: string;
  subject: string;
  message: string;
}): Promise<string | null> {
  if (!isNotionConfigured() || !DS.tickets) return null;
  const email = input.email.toLowerCase();
  try {
    const customers = await safely("customers", [], () => customersFor(email));
    const page = await notion<{ id: string }>("pages", {
      parent: { type: "data_source_id", data_source_id: DS.tickets },
      properties: {
        Subject: { title: [{ type: "text", text: { content: input.subject.slice(0, 200) } }] },
        Email: { email },
        Name: rich(input.name),
        Message: rich(input.message),
        Status: { select: { name: "New" } },
        Customer: { relation: customers.map((c) => ({ id: c.id })) },
      },
    });
    return page.id;
  } catch (err) {
    console.error("[portal] Notion ticket failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

/* ------------------------------------------------------------ comments ---- */

// What a client writes on a project, a deliverable, a requested resource, a
// meeting or a piece of the content library is a Notion comment on that very
// page, so the team answers it where it already works. The integration needs
// the "Read comments" and "Insert comments" capabilities.

/** First line of a comment the portal posts; taken off when shown to the client. */
const COMMENT_HEADER = "تعليق من بوابة العملاء";
/** First line of the comment that goes with files the client sent. */
const SENT_HEADER = "ملفات من بوابة العملاء";
/** First line of the comment that says what the client changed on a resource. */
const EDIT_HEADER = "تعديل من بوابة العملاء";
/** What the client wrote starts with one of these. */
const CLIENT_HEADERS = [COMMENT_HEADER, SENT_HEADER, EDIT_HEADER];

/**
 * How the team answers a client. Notion keeps every comment of a page in one
 * thread, the team's own talk included, so a comment reaches the client only
 * when it starts with this word and a colon. Anything else stays internal.
 */
const TO_CLIENT = /^\s*للعميل\s*[:：]\s*/;
/** Last line of each client's comment, so the team knows. Taken off like the first. */
const REPLY_HINT = "↩ للرد على العميل ابدأ الكومنت بـ «للعميل:». أي كومنت تاني داخلي ومش بيظهر له.";

/**
 * The Notion users tagged in every comment, so Notion notifies them: the
 * director and the accounts lead. NOTION_PORTAL_NOTIFY replaces them (user
 * ids separated by commas; "none" tags nobody).
 */
const notified = () =>
  (process.env.NOTION_PORTAL_NOTIFY?.trim() || "fcecbe91-7db5-4199-bffd-e61d86fcac5f,2a7d872b-594c-81c4-8456-000242281fea")
    .split(/[\s,]+/)
    .filter((id) => /^[0-9a-f-]{32,36}$/i.test(id));

/** For the team, when files the client sent could not go on the row's Files column. */
const FILES_IN_BODY = "(الملفات في محتوى الصفحة)";

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

/**
 * Posts a client's comment on a page: "<header> · <name> (<email>) · @who @who",
 * the text from the second line on, then `hint`. Should Notion refuse the tags
 * (someone left the workspace), the comment goes in without them. `quiet`
 * tags nobody.
 */
async function postComment(
  pageId: string,
  header: string,
  from: { name: string; email: string },
  body: string,
  { hint = REPLY_HINT, quiet = false }: { hint?: string; quiet?: boolean } = {},
) {
  const line = `${header} · ${oneLine(from.name)} (${from.email})`.slice(0, 500);
  const plain = (content: string) => ({ type: "text", text: { content } });
  const send = (tags: object[]) =>
    notion("comments", {
      parent: { page_id: pageId },
      rich_text: [
        plain(tags.length ? `${line} ·` : line),
        ...tags,
        plain(`\n${body}`.slice(0, 2000)),
        { ...plain(`\n${hint}`), annotations: { italic: true, color: "gray" } },
      ],
    });
  const tags = (quiet ? [] : notified()).flatMap((id) => [plain(" "), { type: "mention", mention: { type: "user", user: { id } } }]);
  try {
    await send(tags);
  } catch (err) {
    // An unknown user is a 404, like a page that cannot be opened: the second try then fails too.
    if (!tags.length || ![400, 404].includes((err as { status?: number }).status ?? 0)) throw err;
    console.error("[portal] comment tags refused, sent without them:", (err as Error).message);
    await send([]);
  }
}

type NotionComment = {
  id: string;
  discussion_id: string;
  created_time: string;
  created_by: { id: string };
  rich_text: { plain_text: string }[];
};

let botId: Promise<string> | null = null;
const integrationId = () => (botId ??= notion<{ id: string }>("users/me").then((u) => u.id));

/**
 * The client's comments per page, newest first, each with the team's answers
 * to it: the comments that start with «للعميل:» (TO_CLIENT). The team's own
 * talk on the page stays internal. Answers show as "فريق كامبين", never by
 * name. Comments the team resolves in Notion are no longer given by its API,
 * so they go from the portal too. A page that cannot be read is missing from
 * the result. The caller must check the pages are this client's.
 */
export async function getEditThreads(pageIds: string[]): Promise<Record<string, EditThread[]>> {
  if (!isNotionConfigured() || pageIds.length === 0) return {};
  try {
    const me = await integrationId();
    const out: Record<string, EditThread[]> = {};
    // A few at a time: Notion allows about 3 requests a second. Each page's
    // threads are kept for a minute, so only the first visit reads them, and
    // a new comment clears its own (threadsTag).
    for (let i = 0; i < pageIds.length; i += 3) {
      await Promise.all(
        pageIds.slice(i, i + 3).map(async (id) => {
          const threads = await safely("comments", null, () =>
            unstable_cache(() => readThreads(id, me), ["portal-threads-v4", id], {
              revalidate: DATA_SECONDS,
              tags: ["portal", threadsTag(id)],
            })(),
          );
          if (threads) out[id] = threads;
        }),
      );
    }
    return out;
  } catch (err) {
    console.error("[portal] comments:", err instanceof Error ? err.message : err);
    return {};
  }
}

/** The cache tag of one page's comment threads. */
export const threadsTag = (pageId: string) => `portal-threads-${pageId.replace(/-/g, "")}`;

async function readThreads(id: string, me: string): Promise<EditThread[]> {
  const res = await notion<{ results: NotionComment[] }>(`comments?block_id=${id}&page_size=100`);
  // Notion gives the time to the minute only, and lists the oldest first: a
  // stable sort keeps that order inside a minute.
  const list = [...res.results].sort((a, b) => a.created_time.localeCompare(b.created_time));
  const threads: EditThread[] = [];
  for (const c of list) {
    const body = c.rich_text.map((t) => t.plain_text).join("");
    if (c.created_by.id === me) {
      if (!CLIENT_HEADERS.some((h) => body.startsWith(h))) continue;
      // The first line names the client and the last ones guide the team.
      const text = body.split("\n").slice(1).join("\n").replace(REPLY_HINT, "").replace(FILES_IN_BODY, "").trim();
      threads.push({ id: c.id, messages: [{ fromClient: true, text: text || body, created: c.created_time }] });
    } else if (TO_CLIENT.test(body)) {
      const text = body.replace(TO_CLIENT, "").trim();
      if (text) threads.at(-1)?.messages.push({ fromClient: false, text, created: c.created_time });
    }
  }
  return threads.reverse();
}

/**
 * The row a client may comment on: one of their own, of that kind, that the
 * portal shows them (a closed section has none). Null for anything else.
 */
export function commentTarget(data: PortalData, kind: CommentKind, id: string): { id: string; name: string } | null {
  const rows: Record<CommentKind, { id: string; name: string }[]> = {
    project: data.projects,
    deliverable: data.deliverables,
    resource: data.resources,
    meeting: data.meetings,
    library: data.library,
  };
  return rows[kind].find((row) => row.id === id) ?? null;
}

/** Posts a client's comment on a page. The caller must check the page is one of this client's (commentTarget). */
export async function addComment(input: {
  pageId: string;
  name: string;
  email: string;
  message: string;
  /** How the team answers, when it is not by a comment. */
  hint?: string;
}): Promise<boolean> {
  if (!isNotionConfigured()) return false;
  try {
    await postComment(input.pageId, COMMENT_HEADER, input, input.message, { hint: input.hint });
    return true;
  } catch (err) {
    console.error("[portal] comment:", err instanceof Error ? err.message : err);
    return false;
  }
}

/* ---------------------------------------------------- resource uploads ---- */

// A client sends what a resource row asks for from «الموارد المطلوبة»
// (/portal/resources). Files go into Notion's own storage (File Upload API)
// and onto the row's Files property, a link goes there as an external file,
// the row moves to "In reviewing", and a comment on the row says who sent
// what, so the team sees it where it already works. The client can also
// rewrite the row's text and take files off it (editResourceText,
// removeResourceFile). Needs the "Update content" capability (KC rows are
// already edited) and "Insert comments".

/** The status a row moves to once the client sends something, or changes what they sent. */
const REVIEW_STATUS = "In reviewing";
/** The status the team's «تم الاستلام» sets. */
const RECEIVED_STATUS = "Client delivered";
/** The status a row goes back to when the client takes off every file. */
const AWAITING_STATUS = "Awaiting From Client";

/** Notion keeps any Unicode name; only path and control characters go, and the length is capped. */
function safeFilename(raw: string) {
  const name = raw.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim() || "file";
  if (name.length <= 180) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 && name.length - dot <= 10 ? name.slice(dot) : "";
  return name.slice(0, 180 - ext.length) + ext;
}

/**
 * Puts one file in Notion's storage and returns its upload id, which must be
 * attached to a page within the hour (else Notion drops it). The type is left
 * to Notion, from the file's extension: browsers name some types in ways
 * Notion refuses (Windows sends .zip as application/x-zip-compressed).
 */
export async function uploadFileToNotion(file: File): Promise<{ id: string; name: string }> {
  const name = safeFilename(file.name);
  const created = await notion<{ id: string }>("file_uploads", { mode: "single_part", filename: name });
  const form = new FormData();
  form.append("file", file.slice(0, file.size, "application/octet-stream"), name);
  const res = await fetch(`https://api.notion.com/v1/file_uploads/${created.id}/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Notion-Version": NOTION_VERSION },
    body: form,
    cache: "no-store",
  });
  if (!res.ok) {
    const message = `Notion ${res.status} on file_uploads/send: ${(await res.text()).slice(0, 200)}`;
    throw Object.assign(new Error(message), { status: res.status });
  }
  return { id: created.id, name };
}

type FileValue =
  | { name: string; type: "external"; external: { url: string } }
  | { name: string; type: "file"; file: { url: string } }
  | { name: string; type: "file_upload"; file_upload: { id: string } };

/** "رابط · drive.google.com" for a link the client sent. */
function linkName(url: string) {
  try {
    return `رابط · ${new URL(url).hostname.replace(/^www\./, "")}`;
  } catch {
    return "رابط";
  }
}

/** The row's Status change to `target`, if its database has that option and the row is not there yet. */
async function statusChange(page: NotionPage, target: string): Promise<Record<string, unknown> | null> {
  const key = Object.keys(page.properties).find((k) => k.trim() === "Status");
  if (!key) return null;
  const current = page.properties[key];
  if (choice(current).trim().toLowerCase() === target.toLowerCase()) return null;
  const source = page.parent?.data_source_id;
  if (!source || (current.type !== "status" && current.type !== "select")) return null;
  const schema = await notion<{
    properties: Record<string, { type: string; status?: { options: { name: string }[] }; select?: { options: { name: string }[] } }>;
  }>(`data_sources/${source}`);
  const def = schema.properties[key];
  const options = (def?.status ?? def?.select)?.options ?? [];
  const option = options.find((o) => o.name.trim().toLowerCase() === target.toLowerCase());
  if (!option) return null;
  return { [key]: current.type === "status" ? { status: { name: option.name } } : { select: { name: option.name } } };
}

/**
 * Attaches what a client sent to one of their resource rows. The caller
 * must check the row is one of this client's.
 *
 * Notion replaces a Files property as a whole, so the files already on the
 * row are sent back with the new ones. Should Notion refuse that, the new
 * files go into the row's page body instead, and nothing already there is
 * touched.
 */
export async function sendResource(input: {
  resourceId: string;
  uploads: { id: string; name: string }[];
  link: string | null;
  note: string;
  name: string;
  email: string;
}): Promise<boolean> {
  if (!isNotionConfigured()) return false;
  try {
    const page = await notion<NotionPage>(`pages/${input.resourceId}`);
    const status = isClientResource(choice(prop(page, "Status")))
      ? await safely("resource status", null, () => statusChange(page, REVIEW_STATUS))
      : null;
    const added: FileValue[] = [
      ...input.uploads.map((u) => ({ name: u.name, type: "file_upload" as const, file_upload: { id: u.id } })),
      ...(input.link ? [{ name: linkName(input.link), type: "external" as const, external: { url: input.link } }] : []),
    ];

    const filesKey = filesKeyOf(page);
    let onProperty = false;
    if (filesKey) {
      const kept = keptFiles(page, filesKey);
      try {
        await notion(
          `pages/${page.id}`,
          { properties: { [filesKey]: { files: [...kept, ...added] }, ...(status ?? {}) } },
          "PATCH",
        );
        onProperty = true;
      } catch (err) {
        if ((err as { status?: number }).status !== 400) throw err;
        console.error("[portal] resource files property refused, using the page body:", (err as Error).message);
      }
    }
    if (!onProperty) {
      const when = new Date().toISOString().slice(0, 10);
      await notion(
        `blocks/${page.id}/children`,
        {
          children: [
            {
              type: "paragraph",
              paragraph: {
                rich_text: [
                  { type: "text", text: { content: `${SENT_HEADER} · ${input.name} · ${when}` }, annotations: { bold: true } },
                ],
              },
            },
            ...input.uploads.map((u) => ({
              type: "file",
              file: { type: "file_upload", file_upload: { id: u.id }, name: u.name },
            })),
            ...(input.link ? [{ type: "bookmark", bookmark: { url: input.link } }] : []),
          ],
        },
        "PATCH",
      );
      if (status) await notion(`pages/${page.id}`, { properties: status }, "PATCH");
    }

    // The comment tells the team. The files are already in, so a refused
    // comment (the integration lacks "Insert comments") does not fail the
    // send; the client's note then goes into the page body, so it is kept.
    const text = [
      input.note,
      ...input.uploads.map((u) => `• ${u.name}`),
      ...(input.link ? [`• ${input.link}`] : []),
      onProperty ? "" : FILES_IN_BODY,
    ]
      .filter(Boolean)
      .join("\n");
    let commented = true;
    try {
      await postComment(page.id, SENT_HEADER, input, text);
    } catch (err) {
      commented = false;
      console.error("[portal] resource comment:", err instanceof Error ? err.message : err);
    }
    if (!commented && input.note) {
      await safely("resource note", null, () =>
        notion(
          `blocks/${page.id}/children`,
          { children: [{ type: "callout", callout: { icon: { type: "emoji", emoji: "📎" }, rich_text: [{ type: "text", text: { content: `${SENT_HEADER} · ${input.name} (${input.email})\n${text}`.slice(0, 2000) } }] } }] },
          "PATCH",
        ),
      );
    }
    return true;
  } catch (err) {
    console.error("[portal] resource send:", err instanceof Error ? err.message : err);
    return false;
  }
}

/** A row's Files column as Notion takes it back: hosted files stay hosted, links stay links. */
function keptFiles(page: NotionPage, filesKey: string): FileValue[] {
  return (page.properties[filesKey].files ?? []).flatMap((f): FileValue[] => {
    const name = f.name || "file";
    if (f.type === "external" && f.external) return [{ name, type: "external", external: { url: f.external.url } }];
    if (f.type === "file" && f.file) return [{ name, type: "file", file: { url: f.file.url } }];
    return [];
  });
}

/**
 * Takes one file off a client's resource row: the one at `index` in the Files
 * column, if it still has that name (else the first with that name). A row
 * the client owes us goes back to "In reviewing", or to "Awaiting From
 * Client" when nothing is left. The caller must check the row is one of this
 * client's. Notion keeps the file in the page's history, where the change is
 * the integration's, so a comment (that tags nobody) names the client.
 */
export async function removeResourceFile(input: {
  resourceId: string;
  index: number;
  name: string;
  from: { name: string; email: string };
}): Promise<"ok" | "gone" | "failed"> {
  if (!isNotionConfigured()) return "failed";
  try {
    const page = await notion<NotionPage>(`pages/${input.resourceId}`);
    const filesKey = filesKeyOf(page);
    if (!filesKey) return "gone";
    const files = keptFiles(page, filesKey);
    const at = files[input.index]?.name === input.name ? input.index : files.findIndex((f) => f.name === input.name);
    if (at < 0) return "gone";
    const left = files.filter((_, i) => i !== at);
    const status = isClientResource(choice(prop(page, "Status")))
      ? await safely("resource status", null, () => statusChange(page, left.length ? REVIEW_STATUS : AWAITING_STATUS))
      : null;
    await notion(`pages/${page.id}`, { properties: { [filesKey]: { files: left }, ...(status ?? {}) } }, "PATCH");
    // The file is off already: a refused comment must not read as a failure.
    await safely("resource file comment", null, () =>
      postComment(page.id, EDIT_HEADER, input.from, `حذف ملف: ${input.name}`, { quiet: true }),
    );
    return "ok";
  } catch (err) {
    console.error("[portal] resource file remove:", err instanceof Error ? err.message : err);
    return "failed";
  }
}

const sameLines = (value: string) => value.replace(/\r\n?/g, "\n").trim();

/** Plain text as Notion takes it: at most 2000 characters a piece, links clickable. */
function toRichText(value: string) {
  const pieces = value.split(/(https?:\/\/[^\s<>"]+)/).flatMap((part, i) => {
    // Odd places are the links the split caught.
    if (i % 2 && part.length <= 2000 && URL.canParse(part)) {
      return [{ type: "text", text: { content: part, link: { url: part } } }];
    }
    return (part.match(/[\s\S]{1,1000}/gu) ?? []).map((content) => ({ type: "text", text: { content } }));
  });
  // Notion takes 100 pieces; with more links than that, they stay plain.
  return pieces.length <= 100
    ? pieces
    : (value.match(/[\s\S]{1,1000}/gu) ?? []).map((content) => ({ type: "text", text: { content } }));
}

/**
 * Writes a client's own text in a resource row's Description. `before` is
 * the text they started from: when the row says something else by now (the
 * team rewrote it), nothing is written and the new text comes back, so
 * neither side loses words unseen. A row we had marked received goes back to
 * review. The comment names the client and quotes the text it replaced: in
 * Notion's page history the change is the integration's. The caller must
 * check the row is one of this client's.
 */
export async function editResourceText(input: {
  resourceId: string;
  before: string;
  text: string;
  name: string;
  email: string;
}): Promise<{ result: "ok" | "same" | "failed" } | { result: "changed"; current: string }> {
  if (!isNotionConfigured()) return { result: "failed" };
  try {
    const page = await notion<NotionPage>(`pages/${input.resourceId}`);
    const key = textKeyOf(page);
    if (!key) return { result: "failed" };
    const current = sameLines(text(page.properties[key]));
    const next = sameLines(input.text);
    if (current === next) return { result: "same" };
    if (current !== sameLines(input.before)) return { result: "changed", current };
    const received = choice(prop(page, "Status")).trim().toLowerCase() === RECEIVED_STATUS.toLowerCase();
    const status = received ? await safely("resource status", null, () => statusChange(page, REVIEW_STATUS)) : null;
    await notion(
      `pages/${page.id}`,
      { properties: { [key]: { rich_text: toRichText(next) }, ...(status ?? {}) } },
      "PATCH",
    );
    // The text is in already: a refused comment must not read as a failure.
    const old = current.length > 1200 ? `${current.slice(0, 1200)}…` : current;
    const what = !current ? "كتب تفاصيل المورد." : next ? "عدّل تفاصيل المورد." : "مسح تفاصيل المورد.";
    await safely("resource edit comment", null, () =>
      postComment(page.id, EDIT_HEADER, input, old ? `${what}\nالنص قبل التعديل:\n${old}` : what),
    );
    return { result: "ok" };
  } catch (err) {
    console.error("[portal] resource text:", err instanceof Error ? err.message : err);
    return { result: "failed" };
  }
}

/**
 * The team's «تم الاستلام»: the row moves to "Client delivered". Throws when
 * Notion refuses; false when the row's database has no such status.
 */
export async function markResourceReceived(resourceId: string): Promise<boolean> {
  const page = await notion<NotionPage>(`pages/${resourceId}`);
  const status = await statusChange(page, RECEIVED_STATUS);
  if (!status) return choice(prop(page, "Status")).trim().toLowerCase() === RECEIVED_STATUS.toLowerCase();
  await notion(`pages/${page.id}`, { properties: status }, "PATCH");
  return true;
}

/* --------------------------------------------------------------- admin ---- */

/** A KC customer as the director's dashboard (/admin) shows it. */
export type AdminClient = {
  id: string;
  company: string;
  status: string;
  /** KC "Active Projects": the services KMPN runs for them. */
  services: string[];
  emails: string[];
  /** The same addresses, with what each may see. */
  accounts: PortalAccount[];
  /** What KC "Portal Sections" picked, or null for the default set. */
  sections: Section[] | null;
  /** The sections this client actually gets. */
  open: Section[];
  hasDashboard: boolean;
  /** KMPN's own projects, not clients: KC Relation "Internal", or KMPN/كامبين in the name. */
  internal: boolean;
};

function toAdminClient(row: NotionPage): AdminClient {
  const c = toCustomer(row);
  const accounts = accountsOf(row);
  return {
    id: c.id,
    company: c.company,
    status: c.status,
    services: c.services,
    emails: accounts.map((a) => a.email),
    accounts,
    sections: c.sections,
    open: openFor([c.sections]),
    hasDashboard: Boolean(c.dashboardId),
    internal: choice(prop(row, "Relation")) === "Internal" || /kmpn|كامبين/i.test(c.company),
  };
}

const STATUS_RANK: Record<string, number> = { Active: 0, "In Pipeline": 1, "Not started": 2, Paused: 3 };

/** Every KC customer, read fresh: active ones first. */
export async function listClients(): Promise<AdminClient[]> {
  if (!isNotionConfigured()) return [];
  const rows = await query(DS.customers);
  return rows
    .map(toAdminClient)
    .sort((a, b) => (STATUS_RANK[a.status] ?? 4) - (STATUS_RANK[b.status] ?? 4) || a.company.localeCompare(b.company));
}

/** One KC customer, read fresh; null when it is not a KC row. */
export async function getClient(id: string): Promise<AdminClient | null> {
  const row = await customerById(id).catch(() => null);
  return row ? toAdminClient(row) : null;
}

export type AdminTicket = Ticket & { email: string; name: string; customerIds: string[] };

/** Every support ticket, newest first, with who opened it. */
export async function listAllTickets(): Promise<AdminTicket[]> {
  if (!isNotionConfigured() || !DS.tickets) return [];
  const rows = await query(DS.tickets, { sorts: [{ timestamp: "created_time", direction: "descending" }] });
  return rows.map((row) => ({
    id: row.id,
    subject: text(prop(row, "Subject")),
    message: text(prop(row, "Message")),
    reply: text(prop(row, "Reply")),
    status: TICKET_STATUS[choice(prop(row, "Status"))] ?? "new",
    created: row.created_time,
    edited: row.last_edited_time ?? row.created_time,
    email: prop(row, "Email")?.email ?? "",
    name: text(prop(row, "Name")),
    customerIds: (prop(row, "Customer")?.relation ?? []).map((r) => r.id),
  }));
}

// These writes need the "Update content" capability on the KMPN Portal
// integration; without it Notion answers 403.

/** Replaces a customer's "Portal Emails": the linked accounts and what each may see. */
export async function setClientAccounts(id: string, accounts: PortalAccount[]) {
  // Notion takes 2,000 characters in one piece of text; a cut here would drop accounts.
  const pieces = writeAccounts(accounts).match(/[\s\S]{1,2000}/g) ?? [];
  const value = { rich_text: pieces.map((content) => ({ type: "text", text: { content } })) };
  await notion(`pages/${id}`, { properties: { "Portal Emails": value } }, "PATCH");
}

/** Replaces a customer's "Portal Sections"; null clears it (the default set). */
export async function setClientSections(id: string, sections: Section[] | null) {
  const multi = (sections ?? []).map((s) => ({ name: SECTION_OPTION[s] }));
  await notion(`pages/${id}`, { properties: { "Portal Sections": { multi_select: multi } } }, "PATCH");
}

const TICKET_OPTION: Record<TicketStatus, string> = {
  new: "New",
  progress: "In progress",
  answered: "Answered",
  closed: "Closed",
};

/** The team's reply and status on a ticket; the client sees both. */
export async function saveTicket(id: string, input: { status: TicketStatus; reply: string }) {
  await notion(
    `pages/${id}`,
    { properties: { Status: { select: { name: TICKET_OPTION[input.status] } }, Reply: rich(input.reply) } },
    "PATCH",
  );
}

/* ---------------------------------------------------------- shared ---- */

// The director's HR pages (lib/hr) use the same token, retries and paging.
export { notion as notionCall, query as notionQuery };
// For the partner portal (lib/partners/notion.ts), which reads its own databases the same way.
export { choice as notionChoice, isTransient, keepComplete, postComment, prop as notionProp, rich as notionRich, text as notionText };
export type { NotionPage, NotionProp };

/** "Portal - Support Tickets": comments on deliverables go there too (lib/portal/client-deliveries.ts). */
export const ticketsSource = () => DS.tickets;
