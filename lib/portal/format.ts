import type { InvoiceStatus, TicketStatus } from "./notion";

/** "Active Projects" options in Notion → what the client reads. */
const SERVICES: Record<string, string> = {
  Shopify: "متجر شوبيفاي",
  "Social Content": "محتوى السوشيال ميديا",
  Performance: "التسويق بالأداء",
  Copywrite: "كتابة المحتوى",
  LightFunnel: "صفحات البيع",
  Studio: "الهوية البصرية",
};

export const serviceLabel = (name: string) => SERVICES[name] ?? name;

export type Tone = "ok" | "warn" | "bad" | "info" | "off";
type Label = [string, Tone];

/** Notion status names vary in case between databases; match lower-cased. */
const lookup = (map: Record<string, Label>, raw: string): Label =>
  map[raw.trim().toLowerCase()] ?? [raw || "—", "off"];

const PROJECT: Record<string, Label> = {
  planning: ["قادم", "info"],
  "not started": ["لم يبدأ", "off"],
  "in progress": ["قيد التنفيذ", "warn"],
  active: ["قيد التنفيذ", "warn"],
  "partially delivered": ["تسليم جزئي", "warn"],
  delivered: ["تم التسليم", "ok"],
  approved: ["معتمد", "ok"],
  done: ["تم", "ok"],
  paused: ["متوقف مؤقتًا", "off"],
};

const MEETING: Record<string, Label> = {
  planning: ["قادم", "info"],
  active: ["جارٍ", "warn"],
  "closed & noted": ["تم", "ok"],
  "closed & draft": ["تم", "ok"],
  // Took place; the team is still writing the notes (the meeting opens once "Closed & Noted").
  "closed & notes in progress": ["المحضر قيد الكتابة", "warn"],
};

const RESOURCE: Record<string, Label> = {
  "awaiting from client": ["لم يسلّم بعد", "bad"],
  "in reviewing": ["قيد المراجعة", "info"],
  "partially delivered": ["تم جزئيًا", "warn"],
  "client delivered": ["تم الاستلام", "ok"],
  // RugMorph's two libraries (required from / for the client).
  "fully delivered": ["تم الاستلام", "ok"],
  "awaiting from kmpn": ["يجهّزه فريقنا", "info"],
};

const DELIVERABLE: Record<string, Label> = {
  "awaiting from kmpn": ["قيد التجهيز", "info"],
  "in reviewing": ["قيد المراجعة", "warn"],
  "partially delivered": ["تسليم جزئي", "warn"],
  "fully delivered": ["تم التسليم", "ok"],
};

const CONTRACT: Record<string, Label> = {
  "not started": ["قيد الإعداد", "info"],
  "in progress": ["قيد الإعداد", "info"],
  reviewing: ["قيد المراجعة", "warn"],
  completed: ["نهائي", "ok"],
  archived: ["مؤرشف", "off"],
};

/** "Type" options of a client's Deliverables database. */
export const DELIVERABLE_TYPES: { key: string; label: string }[] = [
  { key: "Creative library", label: "مكتبة المحتوى" },
  { key: "Documents", label: "المستندات" },
  { key: "Guidelines", label: "الأدلة الإرشادية" },
  { key: "Sheets", label: "الشيتات" },
];

/** Whether a deliverable with these types is of this one, however the team typed it. */
export const hasType = (types: string[], key: string) =>
  types.some((t) => t.trim().toLowerCase() === key.toLowerCase());

export const deliverableType = (key: string) =>
  DELIVERABLE_TYPES.find((t) => t.key.toLowerCase() === key.trim().toLowerCase())?.label ?? key;

export const deliverableStatus = (raw: string) => lookup(DELIVERABLE, raw);
export const contractStatus = (raw: string) => lookup(CONTRACT, raw);
export const contractKind = (kind: "contract" | "proposal" | null) =>
  kind === "contract" ? "عقد" : kind === "proposal" ? "عرض سعر" : "";

export const projectStatus = (raw: string) => lookup(PROJECT, raw);
export const meetingStatus = (raw: string) => lookup(MEETING, raw);

/**
 * A meeting's label for the client. The team often leaves a meeting that
 * already took place as "Planning", so a past date never reads «قادم».
 */
export const meetingLabel = (raw: string, date: string | null): Label => {
  const label = meetingStatus(raw);
  if (!date || label[0] !== "قادم") return label;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(date) < today ? ["انتهى", "off"] : label;
};
export const resourceStatus = (raw: string) => lookup(RESOURCE, raw);

/** Resources still waiting on the client. */
export const isAwaiting = (raw: string) => raw.trim().toLowerCase() === "awaiting from client";

/**
 * Resources the client owes us: asked for, sent in part, being reviewed or
 * received. The client can change any resource they see (the director's rule,
 * 2026-12-16), but only these move with it, back to review; what KMPN
 * prepares for the client keeps the status the team gave it.
 */
export const isClientResource = (raw: string) =>
  ["awaiting from client", "partially delivered", "in reviewing", "client delivered"].includes(raw.trim().toLowerCase());

/** «لم يسلّم بعد»: what is still wanted from the client, whole or in part. */
export const isPendingResource = (raw: string) =>
  ["awaiting from client", "partially delivered"].includes(raw.trim().toLowerCase());

/** «سلّمته»: what the client sent, being reviewed or received. */
export const isSentResource = (raw: string) =>
  ["in reviewing", "client delivered", "fully delivered"].includes(raw.trim().toLowerCase());

/** Where the team's «تم الاستلام» shows: the client sent something we have not confirmed yet. */
export const canReceiveResource = (raw: string) =>
  ["in reviewing", "partially delivered"].includes(raw.trim().toLowerCase());

/**
 * Largest file the portal takes, per file. Vercel accepts at most 4.5 MB in
 * one request, so each file goes up on its own; bigger ones come as a link.
 */
export const RESOURCE_FILE_MAX = 4 * 1024 * 1024;

/** Files in one send. */
export const RESOURCE_FILES_PER_SEND = 10;

/** Longest text the client can save on a resource. */
export const RESOURCE_TEXT_MAX = 6000;

export const isDoneProject = (raw: string) =>
  ["delivered", "approved", "done"].includes(raw.trim().toLowerCase());

/** Work has started and is not all delivered. */
export const isRunningProject = (raw: string) =>
  ["in progress", "active", "partially delivered"].includes(raw.trim().toLowerCase());

export const CUSTOMER_STATUS: Record<string, Label> = {
  active: ["تعاقد ساري", "ok"],
  "in pipeline": ["قيد التجهيز", "info"],
  "not started": ["لم يبدأ بعد", "info"],
  paused: ["متوقف مؤقتًا", "off"],
  delivered: ["تم التسليم", "ok"],
};

export const customerStatus = (raw: string) => lookup(CUSTOMER_STATUS, raw);

export const INVOICE_STATUS: Record<InvoiceStatus, Label> = {
  unpaid: ["مستحقة", "warn"],
  paid: ["مدفوعة", "ok"],
  overdue: ["متأخرة", "bad"],
  void: ["ملغاة", "off"],
};

export const TICKET_STATUS: Record<TicketStatus, Label> = {
  new: ["جديدة", "info"],
  progress: ["قيد المتابعة", "warn"],
  answered: ["تم الرد", "ok"],
  closed: ["مغلقة", "off"],
};

// Latin digits, like the rest of the site.
const DATE = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

export const formatDate = (iso: string | null) => (iso ? DATE.format(new Date(iso)) : "—");

const DATE_TIME = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Cairo",
});

/** With the hour, on Cairo's clock wherever the server runs; «ص» and «م» stay on the hour's line. */
export const formatDateTime = (iso: string | null) =>
  iso ? DATE_TIME.format(new Date(iso)).replace(/\s(?=[صم]$)/, "\u00a0") : "—";

const AGO = new Intl.RelativeTimeFormat("ar-EG-u-nu-latn", { numeric: "auto" });

/** "قبل 3 ساعات", "أمس". */
export function formatAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 2) return "الآن";
  if (minutes < 60) return AGO.format(-minutes, "minute");
  if (minutes < 24 * 60) return AGO.format(-Math.round(minutes / 60), "hour");
  const days = Math.round(minutes / (24 * 60));
  if (days < 30) return AGO.format(-days, "day");
  if (days < 365) return AGO.format(-Math.round(days / 30), "month");
  return AGO.format(-Math.round(days / 365), "year");
}

const MONTH = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { month: "long", year: "numeric" });

/** "نوفمبر 2026", for grouping deliverables by month. */
export const formatMonth = (iso: string | null) => (iso ? MONTH.format(new Date(iso)) : "بدون تاريخ");

export function formatRange(start: string | null, end: string | null) {
  if (!start) return "";
  return end ? `${formatDate(start)} ← ${formatDate(end)}` : formatDate(start);
}

const DAY = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long", timeZone: "UTC" });
const DAY_YEAR = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "13 ديسمبر", for short lines: the year only on a day of another year over six months away. */
export function formatDay(iso: string) {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  const now = new Date();
  const near = Math.abs(date.getTime() - now.getTime()) < 183 * 864e5;
  return (near || date.getUTCFullYear() === now.getUTCFullYear() ? DAY : DAY_YEAR).format(date);
}

/** "1 – 13 ديسمبر", "6 ديسمبر – 20 يناير", "من 20 ديسمبر". */
export function formatDays(start: string | null, end: string | null) {
  if (!start) return "";
  if (!end) return `من ${formatDay(start)}`;
  if (start.slice(0, 10) === end.slice(0, 10)) return formatDay(start);
  return `${start.slice(0, 7) === end.slice(0, 7) ? Number(start.slice(8, 10)) : formatDay(start)} – ${formatDay(end)}`;
}

export function formatMoney(amount: number | null, currency: string) {
  if (amount === null) return "—";
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(amount)} ${currency}`;
}

/** What a client can comment on; each comment lands on that row's own Notion page (lib/portal/notion.ts). */
export const COMMENT_KINDS = ["project", "deliverable", "resource", "meeting", "library"] as const;
export type CommentKind = (typeof COMMENT_KINDS)[number];
export const isCommentKind = (raw: string): raw is CommentKind => (COMMENT_KINDS as readonly string[]).includes(raw);
/** The longest comment, in characters (Notion takes 2000 in one piece). */
export const COMMENT_MAX = 1800;
