import type { Direction, Fit, Payment, Section, Stage } from "./types";

/** Notion's values in the portal's Arabic. No server code: the forms and tables in the browser use them too. */

export const SECTION_LABEL: Record<Section, string> = {
  overview: "الرئيسية",
  clients: "العملاء",
  referrals: "الترشيحات",
  portfolio: "أعمالنا",
  meetings: "الاجتماعات",
};

export const STAGE_LABEL: Record<Stage, string> = {
  "Awaiting Feedback": "بانتظار رأيكم",
  "Under Review": "قيد المراجعة",
  "Client Contacted": "تواصلنا مع العميل",
  "Meeting Scheduled": "تحدد اجتماع",
  "Closed Won": "تم الاتفاق",
  "Not a Fit": "غير مناسب",
};

export const STAGE_TONE: Record<Stage, string> = {
  "Awaiting Feedback": "warn",
  "Under Review": "info",
  "Client Contacted": "info",
  "Meeting Scheduled": "info",
  "Closed Won": "ok",
  "Not a Fit": "off",
};

export const FIT_LABEL: Record<Fit, string> = { Yes: "نعم", Maybe: "ربما", No: "لا" };

export const PAYMENT_LABEL: Record<Payment, string> = { "Not due yet": "لم تُستحق بعد", Due: "مستحقة", Paid: "مدفوعة" };
export const PAYMENT_TONE: Record<Payment, string> = { "Not due yet": "off", Due: "warn", Paid: "ok" };

const COMPANY: Record<string, string> = {
  "Active & Running": "تعمل الآن",
  Closed: "مغلقة",
  "Migrated outside Shopify": "انتقل من Shopify",
};
const PRIORITY: Record<string, string> = { High: "عالية", Medium: "متوسطة", Low: "منخفضة" };
const PROJECT: Record<string, string> = {
  Backlog: "لم يبدأ",
  Planning: "في التخطيط",
  "In Progress": "قيد التنفيذ",
  Paused: "متوقف مؤقتًا",
  Delivered: "تم التسليم",
  Canceled: "ملغي",
};

const read = (map: Record<string, string>) => (value: string | null) => (value ? (map[value] ?? value) : null);
export const companyLabel = read(COMPANY);
export const priorityLabel = read(PRIORITY);
export const projectLabel = read(PROJECT);

/** Who pays the commission, then who gets it. */
export const sides = (from: Direction, partner: string): [string, string] =>
  from === "kmpn" ? [partner, "كامبين"] : ["كامبين", partner];

/** "عميل واحد"، "عميلان"، "9 عملاء"، "16 عميلًا". */
export const clientsCount = (n: number) =>
  n === 1 ? "عميل واحد" : n === 2 ? "عميلان" : n >= 3 && n <= 10 ? `${n} عملاء` : `${n} عميلًا`;
