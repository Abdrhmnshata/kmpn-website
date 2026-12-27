import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { unstable_cache } from "next/cache";
import { unzip } from "@/lib/zip";
import { deliverableKey, onlyPicked } from "./access";
import {
  deliveryCustomerIds,
  isNotionConfigured,
  notionCall,
  notionQuery,
  ticketsSource,
  type NotionPage,
  type NotionProp,
  type PortalData,
} from "./notion";

/**
 * What KMPN handed a client outside Notion, for now: each client's
 * «التسليمات» shows a tab per kind of deliverable it actually received
 * (a timeline, ready files, a landing page, a blog…), next to the ad
 * reports and the content library when it has those.
 *
 * This repository is public, so nothing here may be private. The entries
 * hold only titles, public addresses and Notion ids. A page or file the
 * team made (a blog, a map, a PDF) is served by /api/delivery from the
 * "Files" of its row in Notion's "Client Deliverables":
 *   a PDF          the row's first .pdf;
 *   a whole site   its .zip, with index.html at the top;
 *   a single page  its .html.
 * So the team updates it by replacing the file there. A link that opens a
 * client's file (a published Adobe link) is private too: it sits in the
 * server-only variable its option names (linkEnv). Until its source is set,
 * a deliverable, or that option, is not shown.
 *
 * Every deliverable takes comments. One with its own Notion page (`page`)
 * gets them there, like any other row of the portal. Without a page, or
 * while the integration cannot open it, they are rows of "Portal - Support
 * Tickets" titled «تعليق على «…»», which the team answers in Reply.
 */

export type DeliveryOption = {
  /** "الخيار الأول" */
  label: string;
  title: string;
  text: string;
  /** A public link, opened in a new tab. */
  href?: string;
  /** Or a private one, kept in this server-only variable (https only). */
  linkEnv?: string;
  /** A file of this deliverable, served by /api/delivery. */
  file?: { path: string; name: string; type: "pdf" };
  action: string;
};

type Base = {
  /** Unique, URL-safe: the comment thread, the files' source. */
  key: string;
  /** The tab it sits in; deliverables of one kind share a tab. */
  tab: { key: string; label: string };
  title: string;
  lead: string;
  /** Shown beside the title ("المسودة الأولى"). */
  badge?: string;
  /** When it was handed over (YYYY-MM-DD). */
  date?: string;
  /** Its row in Notion's "Client Deliverables": where comments on it go, and its files. */
  page?: string;
  /** The row that holds its files, when it is not `page` (one hidden from the portal's lists). */
  filesRow?: string;
};

export type ClientDelivery = Base &
  (
    | { kind: "timeline"; /** The Notion data source with the stages. */ dataSource: string }
    | { kind: "files"; options: DeliveryOption[] }
    | {
        kind: "site";
        /** A live public address; else the page is served from its source. */
        url?: string;
        /** First page of a served site. */
        entry?: string;
        /** What the frame's address bar shows. */
        label: string;
      }
  );

const ARBAH = "41bc45aa-cc37-808c-98fb-cece1ecc3048"; // Arbah - KC

const DELIVERIES: { customerIds: string[]; items: ClientDelivery[] }[] = [
  {
    customerIds: [ARBAH],
    items: [
      {
        key: "arbah-timeline",
        tab: { key: "timeline", label: "المشاريع والخطة الزمنية" },
        kind: "timeline",
        title: "المشاريع الحالية والخطة الزمنية",
        lead: "مراحل العمل مع أرباح بترتيبها ومواعيدها، ويحدّثها فريق كامبين أولًا بأول.",
        dataSource: "435c45aa-cc37-8153-835e-000b43a8f0d8", // Arbah Projects, under Arbah - KC
      },
      {
        key: "arbah-profile",
        page: "436c45aa-cc37-81c4-844c-daafe3672bed",
        tab: { key: "files", label: "الملفات الجاهزة" },
        kind: "files",
        title: "الملف التعريفي لأرباح",
        badge: "المسودة الأولى",
        date: "2026-12-13",
        lead: "الملف نفسه في صيغتين: رابط مباشر تتصفّحه أونلاين، وملف PDF للتحميل والإرسال.",
        options: [
          {
            label: "الخيار الأول",
            title: "رابط مباشر",
            text: "نسخة تفاعلية على Adobe تتصفّحها في المتصفح مباشرة، بدون تحميل.",
            linkEnv: "DELIVERY_URL_ARBAH_PROFILE",
            action: "افتح الرابط المباشر",
          },
          {
            label: "الخيار الثاني",
            title: "ملف PDF",
            text: "23 صفحة، 2.9 ميجابايت. معاينته تحت، أو حمّله وأرسله لفريقك.",
            file: { path: "profile.pdf", name: "Arbah-Profile-1st-Draft.pdf", type: "pdf" },
            action: "تحميل PDF",
          },
        ],
      },
      {
        key: "arbah-packages",
        tab: { key: "files", label: "الملفات الجاهزة" },
        kind: "files",
        title: "خدمات وباقات أرباح",
        badge: "المسودة الأولى",
        date: "2026-12-14",
        lead: "عرض الباقات بأسعارها: اشتراكات الأنشطة الصغيرة والمتوسطة، والباقة المخصصة، والخدمات المنفصلة، والأنظمة المحاسبية.",
        filesRow: "439c45aa-cc37-8027-8777-c655d557b782", // "Quotation"
        options: [
          {
            label: "ملف PDF",
            title: "ملف PDF",
            text: "15 شريحة، 9.4 ميجابايت. معاينته تحت، أو حمّله وأرسله لفريقك.",
            file: { path: "packages.pdf", name: "Arbah-Packages-1st-Draft.pdf", type: "pdf" },
            action: "تحميل PDF",
          },
        ],
      },
      {
        key: "arbah-proposals",
        tab: { key: "proposals", label: "بورتال العروض" },
        kind: "files",
        title: "بورتال عروض الأسعار",
        badge: "نسخة تجريبية",
        date: "2026-12-16",
        lead: "نظام يصدر منه فريقك عروض الأسعار لعملاء أرباح: تكتب بيانات العميل، فيخرج العرض بهوية أرباح، ومعه رابط يوافق منه العميل. الأسعار الحالية للتجربة حتى تؤكّدها.",
        filesRow: "439c45aa-cc37-8053-b3ec-ce80e06c2177", // "Proposal system"
        options: [
          {
            // Opens in its own tab: the portal signs its staff in and refuses to be framed.
            label: "النظام",
            title: "البورتال نفسه",
            text: "الدخول بالبريد وكلمة المرور. فريق كامبين يرسل لك بيانات حسابك.",
            href: "https://arbah-portal.vercel.app/",
            action: "افتح البورتال",
          },
          {
            label: "النموذج",
            title: "نموذج عرض PDF",
            text: "9 صفحات، 1 ميجابايت، لعميل غير حقيقي. زر الموافقة يعمل في العروض الفعلية فقط.",
            file: { path: "proposal-sample.pdf", name: "Arbah-Proposal-Sample.pdf", type: "pdf" },
            action: "تحميل النموذج",
          },
        ],
      },
      {
        key: "arbah-landing",
        page: "436c45aa-cc37-8182-bb66-dbe8158ce043",
        tab: { key: "landing", label: "صفحة الهبوط" },
        kind: "site",
        title: "صفحة الهبوط",
        lead: "الصفحة على رابطها المباشر. جرّبها على الكمبيوتر والموبايل، واكتب ملاحظاتك في خانة التعليقات تحتها.",
        url: "https://arbah-landing-ivory.vercel.app/",
        label: "arbah-landing-ivory.vercel.app",
      },
      {
        key: "arbah-blog",
        page: "436c45aa-cc37-81d6-b5cb-c8886a2b1441",
        tab: { key: "blog", label: "المدونة" },
        kind: "site",
        title: "مدونة أرباح",
        lead: "مقالات عن ضريبة القيمة المضافة والفوترة الإلكترونية والزكاة والرواتب والقوائم المالية، مع حاسبات جاهزة.",
        entry: "index.html",
        label: "مدونة أرباح",
      },
      {
        key: "arbah-map",
        page: "436c45aa-cc37-816e-adbb-fbcbe9fda8ba",
        tab: { key: "map", label: "خريطة استقطاب العملاء" },
        kind: "site",
        title: "خريطة استقطاب عملاء أرباح",
        lead: "عشرة مسارات لجذب عملاء جدد: خمسة تقليدية وخمسة مبنية على Lead magnet، مع مقارنة بينها وخطة إطلاق على مراحل.",
        entry: "index.html",
        label: "خريطة استقطاب عملاء أرباح",
      },
    ],
  },
];

const bare = (id: string) => id.replace(/-/g, "").toLowerCase();

/** A client's deliverables from this file that can be shown now, in order. */
export function deliveriesFor(customerIds: string[]): ClientDelivery[] {
  const wanted = new Set(customerIds.map(bare));
  return DELIVERIES.filter((d) => d.customerIds.some((id) => wanted.has(bare(id))))
    .flatMap((d) => d.items)
    .flatMap((item) => {
      const ready = readyToShow(item);
      return ready ? [ready] : [];
    });
}

/** The ones this account was given, of the clients it opens (./access.ts). */
export function deliveriesOf(data: PortalData): ClientDelivery[] {
  const given = new Set(deliveryCustomerIds(data));
  const items = data.customers
    .filter((c) => given.has(c.id))
    .flatMap((c) => onlyPicked(deliveriesFor([c.id]), c.access?.deliverables, deliverableKey));
  return [...new Map(items.map((item) => [item.key, item])).values()];
}

/**
 * The deliverable with its private links filled in, without the options
 * whose source is not set; null when nothing of it is left to show.
 */
function readyToShow(item: ClientDelivery): ClientDelivery | null {
  if (item.kind === "site") return item.url || hasFiles(item) ? item : null;
  if (item.kind !== "files") return item;
  const options = item.options.flatMap((o) => {
    if (o.linkEnv) {
      const href = process.env[o.linkEnv]?.trim();
      return href && /^https:\/\//.test(href) ? [{ ...o, href }] : [];
    }
    return o.file && !hasFiles(item) ? [] : [o];
  });
  return options.length ? { ...item, options } : null;
}

function deliveryByKey(key: string) {
  for (const d of DELIVERIES) {
    const item = d.items.find((i) => i.key === key);
    if (item) return { item, customerIds: d.customerIds };
  }
  return null;
}

/* ------------------------------------------------------------- links ---- */

/*
 * A served page runs in a sandbox (an opaque origin, apart from the portal),
 * where the browser sends no cookies with its own requests: its stylesheet,
 * pictures and links would all fail a sign-in check. So the portal hands out
 * signed links instead, made for the signed-in client (or the director) and
 * good for half a day: /api/delivery/<key>.<expiry>.<signature>/<path>.
 */

const LINK_HOURS = 12;

function linkSecret(): Buffer | null {
  const seed = process.env.DELIVERY_LINK_SECRET?.trim() || process.env.NOTION_PORTAL_TOKEN?.trim();
  return seed ? createHash("sha256").update(`kmpn-delivery-links:${seed}`).digest() : null;
}

const sign = (secret: Buffer, payload: string) =>
  createHmac("sha256", secret).update(payload).digest("base64url").slice(0, 32);

/** The served address of a deliverable's file, or null when links cannot be signed. */
export function deliveryLink(key: string, file: string): string | null {
  const secret = linkSecret();
  if (!secret) return null;
  // On the hour, so a page shows the same address all hour and its frame is not reloaded.
  const expires = (Math.ceil(Date.now() / 3_600_000) + LINK_HOURS) * 3600;
  const payload = `${key}.${expires.toString(36)}`;
  return `/api/delivery/${payload}.${sign(secret, payload)}/${file}`;
}

/** The deliverable a link stands for, when its signature holds and it has not expired. */
export function openDeliveryLink(token: string) {
  const m = /^([a-z0-9-]{1,60})\.([0-9a-z]{1,10})\.([\w-]{32})$/.exec(token);
  const secret = linkSecret();
  if (!m || !secret) return null;
  const expected = Buffer.from(sign(secret, `${m[1]}.${m[2]}`));
  const given = Buffer.from(m[3]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (parseInt(m[2], 36) * 1000 < Date.now()) return null;
  return deliveryByKey(m[1]);
}

/* ------------------------------------------------------------ source ---- */

const SAFE_PATH = /^(?!.*\.\.)[\w-]+(\/[\w.-]+)*\.[a-z0-9]{2,5}$/i;

/** May this file of the deliverable be served? Sites: any of their files; files: only those listed. */
export function servable(item: ClientDelivery, file: string) {
  if (!SAFE_PATH.test(file)) return false;
  if (item.kind === "site") return !item.url;
  if (item.kind === "files") return item.options.some((o) => o.file?.path === file);
  return false;
}

const filesRow = (item: ClientDelivery) => item.filesRow ?? item.page ?? null;

/** Can this deliverable's files be served? */
const hasFiles = (item: ClientDelivery) => filesRow(item) !== null && isNotionConfigured();

/**
 * The first file of these types on a Notion row, first type first. Notion's
 * links to uploads end after an hour, so the row is read for a fresh one.
 */
async function rowFile(row: string, types: string[]): Promise<{ type: string; res: Response } | null> {
  const page = await notionCall<NotionPage>(`pages/${row}`);
  const files = page.properties.Files?.files ?? [];
  for (const type of types) {
    const url = files.find((f) => f.file && f.name?.toLowerCase().endsWith(`.${type}`))?.file?.url;
    if (!url) continue;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`file of ${row}: HTTP ${res.status}`);
    return { type, res };
  }
  return null;
}

/*
 * A site's files, kept in memory for a few minutes: one visit asks for the
 * page, its styles, its pictures and then its next pages.
 */
const SITE_MS = 5 * 60 * 1000;
const sites = new Map<string, { at: number; files: Promise<Map<string, Buffer>> }>();

function siteFiles(row: string, entry: string): Promise<Map<string, Buffer>> {
  const kept = sites.get(row);
  if (kept && Date.now() - kept.at < SITE_MS) return kept.files;
  const files = (async () => {
    const found = await rowFile(row, ["zip", "html"]);
    if (!found) return new Map<string, Buffer>();
    const body = Buffer.from(await found.res.arrayBuffer());
    return found.type === "zip" ? unzip(body) : new Map([[entry, body]]);
  })();
  sites.set(row, { at: Date.now(), files });
  files.catch(() => sites.delete(row)); // a failed read is tried again next time
  return files;
}

/** One file of a served deliverable, from its Notion row; null when the row has none. */
export async function readDeliveryFile(item: ClientDelivery, file: string): Promise<Response | null> {
  const row = filesRow(item);
  if (!row || !isNotionConfigured()) return null;
  if (item.kind !== "site") return (await rowFile(row, ["pdf"]))?.res ?? null;
  const body = (await siteFiles(row, item.entry ?? "index.html")).get(file);
  return body ? new Response(new Uint8Array(body)) : null;
}

/* ---------------------------------------------------------- timeline ---- */

export type StageStatus = "todo" | "doing" | "done";

export type TimelineStage = {
  id: string;
  name: string;
  status: StageStatus;
  start: string | null;
  end: string | null;
  /** As written in Notion ("45 days", "Up to situation"). */
  duration: string;
  scope: string[];
  needs: string[];
  /** The next stage waits for this one. */
  blocking: boolean;
  /** What it waits for ("Ads copies"). */
  waitingOn: string;
};

const plain = (p: NotionProp | undefined) =>
  (p?.title ?? p?.rich_text ?? []).map((t) => t.plain_text).join("").trim();
const choice = (p: NotionProp | undefined) => (p?.status?.name ?? p?.select?.name ?? "").trim();

function stageStatus(raw: string): StageStatus {
  const s = raw.toLowerCase();
  if (s === "done" || s === "delivered") return "done";
  if (s === "in progress" || s === "active") return "doing";
  return "todo";
}

/**
 * The stages of a client's timeline database, in order. Only these fields
 * leave Notion: not the team's "Note" column or the page bodies.
 */
export function readTimeline(dataSource: string): Promise<TimelineStage[]> {
  return unstable_cache(
    async () => {
      if (!isNotionConfigured()) return [];
      const rows: NotionPage[] = await notionQuery(dataSource, {
        sorts: [{ property: "Order", direction: "ascending" }],
      });
      return rows
        .map((row) => {
          const p = row.properties;
          const dates = p.Dates?.date ?? null;
          return {
            id: row.id,
            name: plain(p.Stage),
            status: stageStatus(choice(p.Status)),
            start: dates?.start ?? null,
            end: dates?.end ?? null,
            duration: plain(p.Duration),
            scope: plain(p["Scope of work"])
              .split(/\s+·\s+/)
              .map((s) => s.trim())
              .filter(Boolean),
            needs: (p["Required resources"]?.multi_select ?? []).map((o) => o.name),
            blocking: choice(p.Blocking).toLowerCase() === "yes",
            waitingOn: plain(p["Blocking note"]),
          };
        })
        .filter((s) => s.name);
    },
    ["delivery-timeline-v1", dataSource],
    { revalidate: 60, tags: ["portal-data"] },
  )();
}

/* ---------------------------------------------------------- comments ---- */

export type DeliveryComment = { id: string; message: string; reply: string; created: string };

/** The ticket title of a comment on this deliverable; comments are matched on it. */
export const commentSubject = (item: { title: string }) => `تعليق على «${item.title}»`;
export const COMMENT_PREFIX = "تعليق على «";

/** The client's comments on their deliverables, by deliverable key, oldest first. */
export function listDeliveryComments(customerIds: string[], items: ClientDelivery[]) {
  const ids = [...new Set(customerIds.map(bare))].sort();
  // Two accounts of one client may be shown different deliverables.
  const shown = items.map((i) => i.key).sort();
  return unstable_cache(
    async (): Promise<Record<string, DeliveryComment[]>> => {
      const source = ticketsSource();
      if (!isNotionConfigured() || !source || !ids.length || !items.length) return {};
      const rows: NotionPage[] = await notionQuery(source, {
        filter: {
          and: [
            { property: "Subject", title: { starts_with: COMMENT_PREFIX } },
            { or: ids.map((id) => ({ property: "Customer", relation: { contains: id } })) },
          ],
        },
        sorts: [{ timestamp: "created_time", direction: "ascending" }],
      });
      const bySubject = new Map(items.map((i) => [commentSubject(i), i.key]));
      const out: Record<string, DeliveryComment[]> = {};
      for (const row of rows) {
        const key = bySubject.get(plain(row.properties.Subject));
        if (!key) continue;
        (out[key] ??= []).push({
          id: row.id,
          message: plain(row.properties.Message),
          reply: plain(row.properties.Reply),
          created: row.created_time,
        });
      }
      return out;
    },
    ["delivery-comments-v2", ...ids, ...shown],
    { revalidate: 60, tags: ["delivery-comments"] },
  )().catch((err) => {
    console.error("[delivery-comments]", err instanceof Error ? err.message : err);
    return {} as Record<string, DeliveryComment[]>;
  });
}
