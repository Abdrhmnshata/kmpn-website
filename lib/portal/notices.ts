import type { Code } from "@/lib/fawry/codes";
import { formatDate, isAwaiting } from "./format";
import type { Deliverable, PortalData } from "./notion";

/**
 * The bell of the client's portal: what is new or wanted from them, worked
 * out from the same data the pages show, so it never tells of something the
 * account cannot open. What is done with (a code paid, a resource sent, an
 * invoice paid) leaves it by itself. Which ones were seen is kept per account
 * (./notices-data.ts).
 */

export type Notice = {
  /** Unique, and a new one when the client should be told again (a meeting moved). */
  id: string;
  kind: "fawry" | "resources" | "deliverables" | "meetings" | "invoices" | "support";
  title: string;
  text: string;
  /** A portal path. */
  href: string;
  at: string;
};
export type BellNotice = Notice & { unread: boolean };

const DAY = 864e5;
/** News older than this is no longer news. What is still wanted stays. */
const NEWS_DAYS = 30;
const MAX = 30;

const nf = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const CURRENCY: Record<string, string> = { EGP: "ج.م", SAR: "ر.س", USD: "دولار" };

/** `codes` and `fawryHref`: the codes this account may pay and where; `placeOf`: the tab of «التسليمات» each deliverable is in. */
export function noticesFrom(
  data: PortalData,
  codes: Code[],
  fawryHref: string | null,
  placeOf: (d: Deliverable) => { view: string; title: string },
  now = new Date(),
): Notice[] {
  const since = new Date(now.getTime() - NEWS_DAYS * DAY).toISOString();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(now);
  const list: Notice[] = [];

  if (fawryHref) {
    for (const c of codes) {
      if (c.status !== "Pending") continue;
      list.push({
        id: `fawry:${c.id}`,
        kind: "fawry",
        title: `كود شحن جديد بقيمة ${nf(c.amount)} ج.م`,
        text: `الكود ${c.code} · الدفع قبل ${formatDate(c.day)}`,
        href: fawryHref,
        at: c.added || c.day,
      });
    }
  }
  for (const r of data.resources) {
    if (!isAwaiting(r.status)) continue;
    list.push({
      id: `resource:${r.id}`,
      kind: "resources",
      title: `مطلوب منك: ${r.name}`,
      text: r.due ? `مطلوب قبل ${formatDate(r.due)}` : "أرسله من صفحة الموارد المطلوبة",
      href: "/portal/resources",
      at: r.added,
    });
  }
  for (const i of data.invoices) {
    if (i.status !== "unpaid" && i.status !== "overdue") continue;
    const amount = i.amount === null ? "" : `${nf(i.amount)} ${CURRENCY[i.currency] ?? i.currency}`;
    list.push({
      id: `invoice:${i.id}:${i.status}`,
      kind: "invoices",
      title: i.status === "overdue" ? `فاتورة متأخرة ${i.number}`.trim() : `فاتورة جديدة ${i.number}`.trim(),
      text: [amount, i.due ? `تستحق ${formatDate(i.due)}` : ""].filter(Boolean).join(" · "),
      href: "/portal/invoices",
      at: i.issued ?? i.added,
    });
  }
  for (const m of data.meetings) {
    // A date without a time is the whole day.
    if (!m.date || m.date.slice(0, 10) < today || Date.parse(m.date) > now.getTime() + 14 * DAY || !m.dated) continue;
    list.push({
      id: `meeting:${m.id}:${m.date}`,
      kind: "meetings",
      title: `اجتماع قادم: ${m.name}`,
      text: formatDate(m.date),
      href: "/portal/meetings",
      at: m.added,
    });
  }
  for (const d of data.deliverables) {
    // Still being made: nothing to open yet.
    if (/^awaiting/i.test(d.status.trim())) continue;
    // A row is often made long before the work is handed over.
    const handed = d.date && d.date.slice(0, 10) <= today && d.date > d.added ? d.date : d.added;
    if (handed < since) continue;
    const { view, title } = placeOf(d);
    list.push({
      id: `deliverable:${d.id}`,
      kind: "deliverables",
      title: `تسليم جديد: ${title}`,
      text: d.note.slice(0, 90),
      href: view === "library" ? "/portal/deliverables/library" : `/portal/deliverables?d=${encodeURIComponent(view)}`,
      at: handed,
    });
  }
  for (const t of data.tickets) {
    if (!t.reply || t.edited < since) continue;
    list.push({
      // A longer or changed reply is a new one.
      id: `ticket:${t.id}:${t.reply.length}`,
      kind: "support",
      title: `رد على طلبك: ${t.subject}`,
      text: t.reply.slice(0, 90),
      href: "/portal/support",
      at: t.edited,
    });
  }
  return list.sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX);
}
