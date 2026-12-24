import type { Tone } from "@/lib/portal/format";

/** The names kept in the database (English) → what the director reads on /admin/hr. */

type Label = [string, Tone];

export const DEPARTMENT: Record<string, string> = {
  Management: "الإدارة",
  "Account Management": "إدارة الحسابات",
  Performance: "التسويق بالأداء",
  Content: "المحتوى",
  Design: "التصميم",
  Video: "الفيديو",
  Shopify: "شوبيفاي",
  Accounting: "الحسابات",
};

export const EMPLOYEE_STATUS: Record<string, Label> = {
  Active: ["شغّال", "ok"],
  Probation: ["فترة اختبار", "warn"],
  "On hold": ["متوقف", "off"],
  Left: ["ساب الشركة", "off"],
};

/** Employment type: full-time, part-time or on a contract. */
export const CONTRACT: Record<string, string> = {
  "Full-time": "دوام كامل",
  "Part-time": "دوام جزئي",
  Contract: "متعاقد",
};

/** Filter keys for ?type= on the team page. */
export const CONTRACT_KEY: Record<string, string> = { "Full-time": "full", "Part-time": "part", Contract: "contract" };

export const contractLabel = (raw: string) => CONTRACT[raw] ?? "مش متحدد";

export const LEAVE_TYPE: Record<string, string> = {
  Annual: "سنوية",
  Sick: "مرضي",
  Unpaid: "بدون مرتب",
  Emergency: "عارضة",
  Remote: "شغل من البيت",
};

export const LEAVE_STATUS: Record<string, Label> = {
  Pending: ["مستنية رد", "warn"],
  Approved: ["موافَق عليها", "ok"],
  Rejected: ["مرفوضة", "bad"],
  Cancelled: ["اتلغت", "off"],
};

export const TRANSFER: Record<string, Label> = {
  "Not started": ["لسه", "off"],
  "Submitted to bank": ["في البنك", "info"],
  Done: ["اتحوّل", "ok"],
};

export const departmentLabel = (raw: string) => DEPARTMENT[raw] ?? (raw || "—");

const MONEY = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export const egp = (amount: number) => `${MONEY.format(Math.round(amount))} ج.م`;

const MONTH = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { month: "long", year: "numeric", timeZone: "UTC" });
/** "2026-11" → "نوفمبر 2026". */
export const monthLabel = (month: string) =>
  /^\d{4}-\d{2}$/.test(month) ? MONTH.format(new Date(`${month}-01T00:00:00Z`)) : month;

const SHORT = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "short", timeZone: "UTC" });
export const shortDate = (iso: string | null) => (iso ? SHORT.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : "—");

export function dayRange(start: string | null, end: string | null) {
  if (!start) return "—";
  return end && end !== start ? `${shortDate(start)} ← ${shortDate(end)}` : shortDate(start);
}

/** "2026-11" ± n months. */
export function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Years and months since a start date, e.g. "سنة و3 شهور". */
export function tenure(start: string | null, now: string) {
  if (!start) return "";
  const [sy, sm] = start.split("-").map(Number);
  const [ny, nm] = now.split("-").map(Number);
  const months = (ny - sy) * 12 + (nm - sm);
  if (months < 1) return "أقل من شهر";
  const y = Math.floor(months / 12);
  const m = months % 12;
  const years = y === 0 ? "" : y === 1 ? "سنة" : y === 2 ? "سنتين" : `${y} سنين`;
  const rest = m === 0 ? "" : m === 1 ? "شهر" : m === 2 ? "شهرين" : `${m} شهور`;
  return [years, rest].filter(Boolean).join(" و");
}

/** "يوم" / "يومين" / "3 أيام" / "12 يوم", as said in Egyptian Arabic. */
export function daysLabel(n: number) {
  if (n === 1) return "يوم";
  if (n === 2) return "يومين";
  if (Number.isInteger(n) && n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوم`;
}

/** Why the database refused a change (HR:<reason>), in words. */
export const HR_REASON: Record<string, string> = {
  setup: "جداول الـ HR لسه متعملتش على Supabase.",
  employee: "الموظف ده مش شغّال حاليًا.",
  range: "التواريخ مش مظبوطة.",
  no_days: "الأيام دي كلها إجازة أصلًا (جمعة وسبت أو إجازة رسمية).",
  overlap: "فيه طلب تاني في نفس الأيام.",
  no_annual: "مفيش رصيد سنوي على الحساب ده. كلّم الإدارة.",
  year: "الطلب داخل على سنتين. قسّمه طلبين، واحد لكل سنة.",
  balance: "الأيام دي أكتر من الرصيد المتاح.",
  casual: "العارضة أقصاها 7 أيام في السنة.",
  missing: "الطلب ده مش موجود.",
  forbidden: "الطلب ده مش من فريقك.",
  done: "الطلب ده اترد عليه خلاص. حدّث الصفحة.",
  reply: "اكتب سبب الرفض.",
  manager_loop: "المدير ده تحت الموظف نفسه في الفريق.",
  email: "الإيميل ده متسجل لموظف تاني.",
  imported: "البيانات اتنقلت قبل كده.",
  serial: "الرقم التسلسلي ده متسجل لأصل تاني.",
  locked: "الشهر ده اتقفل ومبقاش يتعدّل. سجّل التصحيح في الشهر الجاي.",
  not_final: "لسه فيه سطور مش نهائية في الشهر ده.",
  not_in: "لسه ما سجّلتش حضور النهارده.",
  clocked: "حضورك النهارده متسجل بالفعل.",
  times: "الأوقات مش مظبوطة: الانصراف لازم يبقى بعد الحضور.",
  asked: "نفس الطلب ده مبعوت ومستني رد.",
  permission: "الأذونات دي أكتر من المسموح في الشهر.",
  letter: "الخطاب بيتوافق عليه لما يصدر من صفحة الخطابات.",
  asset: "الأصل ده مش متاح دلوقتي.",
};

const TIME = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Cairo",
});
/** A moment, in Cairo: "الأحد، 18 أبريل، 10:12 ص". */
export const dayTime = (iso: string) => TIME.format(new Date(iso));

const LONG = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const longDate = (iso: string) => LONG.format(new Date(`${iso}T00:00:00Z`));

const FIELD: Record<string, string> = {
  name: "الاسم",
  position: "الوظيفة",
  department: "القسم",
  status: "الحالة",
  start_date: "تاريخ التعيين",
  birthday: "عيد الميلاد",
  phone: "الموبايل",
  email: "الإيميل",
  contract: "التعاقد",
  leave_set: "رصيد الإجازات",
  manager_id: "المدير المباشر",
  accountant: "صلاحية المحاسب",
  salary: "المرتب",
  bank: "البنك",
  notes: "الملاحظات",
};

export const REQUEST_KIND: Record<string, string> = {
  correction: "تصحيح حضور",
  permission: "إذن",
  overtime: "أوفرتايم",
  expense: "مصاريف",
  loan: "سلفة",
  letter: "خطاب",
};

export const AREA: Record<string, string> = {
  late: "تأخير",
  early: "انصراف بدري",
  absent: "غياب",
  missing_out: "انصراف مش متسجل",
  manual: "جزاء",
};

export const DOC_KIND: Record<string, string> = {
  id: "البطاقة",
  contract: "عقد العمل",
  certificate: "المؤهل",
  military: "الموقف من التجنيد",
  record: "الفيش",
  insurance: "التأمينات",
  receipt: "إيصال",
  other: "مستند تاني",
};

export const ITEM_KIND: Record<string, string> = {
  bonus: "مكافأة",
  allowance: "بدل",
  deduction: "خصم",
  expense: "مصاريف",
  loan: "سلفة",
};

export const ASSET_STATUS: Record<string, Label> = {
  Available: ["متاح", "ok"],
  Assigned: ["مع موظف", "info"],
  Repair: ["في الصيانة", "warn"],
  Retired: ["خرج من الخدمة", "off"],
};

export const CLOCK_METHOD: Record<string, string> = {
  off: "مقفول",
  free: "من غير تحقق",
  network: "من شبكة المكتب",
  place: "من موقع المكتب",
};

export const ALERT_METRIC: Record<string, string> = {
  late: "مرات تأخير في الشهر",
  absent: "أيام غياب في الشهر",
  overtime: "ساعات أوفرتايم في الشهر",
  document: "يوم قبل انتهاء مستند",
  probation: "يوم قبل نهاية فترة الاختبار (3 شهور)",
};

const LONG_YEAR = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const fullDate = (iso: string | null) => (iso ? LONG_YEAR.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : "—");

/** One row of hr_log in words. Amounts are never in the log, only which fields changed. */
export function logLine(
  r: { action: string; details: Record<string, unknown> },
  who = "موظف",
): string {
  const d = r.details;
  const str = (k: string) => String(d[k] ?? "");
  const leave = `إجازة ${who} (${LEAVE_TYPE[str("type")] ?? "—"}، ${dayRange(str("start") || null, str("end") || null)})`;
  switch (r.action) {
    case "leave.requested":
      return `طلب ${leave}`;
    case "leave.recorded":
      return `تسجيل ${leave}`;
    case "leave.approved":
      return `موافقة على ${leave}`;
    case "leave.forwarded":
      return `موافقة المدير على ${leave}، ومستنية المدير العام`;
    case "leave.rejected":
      return `رفض ${leave}`;
    case "leave.cancelled":
      return `إلغاء ${leave}`;
    case "employee.added":
      return `إضافة ${who} للفريق`;
    case "employee.edited": {
      const fields = (Array.isArray(d.fields) ? d.fields : []).map((f) => FIELD[String(f)] ?? String(f));
      return `تعديل ${who}: ${fields.join("، ") || "من غير تغيير"}`;
    }
    case "payroll.prepared":
      return `تجهيز مرتبات ${monthLabel(str("month"))} (${str("rows")})`;
    case "payroll.edited":
      return `تعديل مرتب ${who} في ${monthLabel(str("month"))}`;
    case "payroll.marked":
      return `مرتبات ${monthLabel(str("month"))}: ${TRANSFER[str("transfer")]?.[0] ?? "—"} (${str("rows")})`;
    case "holiday.saved":
      return `إجازة رسمية: ${str("name")} ${shortDate(str("day") || null)}`;
    case "holiday.removed":
      return `شيل الإجازة الرسمية ${shortDate(str("day") || null)}`;
    case "settings.saved":
      return `تعديل إعدادات الـ HR، من ${shortDate(str("from") || null)}`;
    case "details.saved":
      return `تعديل البيانات الرسمية لـ ${who}`;
    case "document.added":
      return `رفع ${DOC_KIND[str("kind")] ?? "مستند"} لـ ${who}`;
    case "document.removed":
      return `حذف ${DOC_KIND[str("kind")] ?? "مستند"} من ملف ${who}`;
    case "template.saved":
      return `تعديل قالب الخطاب: ${str("title")}`;
    case "letter.issued":
      return `إصدار ${str("title")} لـ ${who}`;
    case "letter.voided":
      return `إلغاء ${str("title")} لـ ${who}`;
    case "attendance.set":
      return `تعديل حضور ${who} يوم ${shortDate(str("day") || null)}`;
    case "penalty.approved":
      return `اعتماد ${AREA[str("area")] ?? "جزاء"} على ${who} يوم ${shortDate(str("day") || null)}`;
    case "penalty.waived":
      return `إعفاء ${who} من ${AREA[str("area")] ?? "جزاء"} يوم ${shortDate(str("day") || null)}`;
    case "penalty.undone":
      return `رجوع في قرار ${AREA[str("area")] ?? "جزاء"} لـ ${who} يوم ${shortDate(str("day") || null)}`;
    case "request.sent":
    case "request.approved":
    case "request.forwarded":
    case "request.rejected":
    case "request.cancelled": {
      const what = `طلب ${REQUEST_KIND[str("kind")] ?? ""} من ${who}${d.day ? ` (${shortDate(str("day"))})` : ""}`;
      if (r.action === "request.approved") return `موافقة على ${what}`;
      if (r.action === "request.forwarded") return `موافقة المدير على ${what}، ومستني المدير العام`;
      if (r.action === "request.rejected") return `رفض ${what}`;
      return r.action === "request.cancelled" ? `سحب ${what}` : what;
    }
    case "item.added":
      return `إضافة ${ITEM_KIND[str("kind")] ?? "بند"} لـ ${who} في ${monthLabel(str("month"))}`;
    case "item.ended":
      return `إيقاف ${ITEM_KIND[str("kind")] ?? "بند"} لـ ${who} من ${monthLabel(str("month"))}`;
    case "loan.closed":
      return `قفل سلفة ${who}`;
    case "payroll.filled":
      return `حساب مرتبات ${monthLabel(str("month"))} من الحضور والبنود (${str("rows")})`;
    case "payroll.locked":
      return `قفل مرتبات ${monthLabel(str("month"))}`;
    case "asset.saved":
      return `حفظ الأصل: ${str("name")}`;
    case "asset.given":
      return `تسليم ${str("name")} لـ ${who}`;
    case "asset.returned":
      return `استلام ${str("name")} من ${who}`;
    case "notice.added":
      return `إعلان جديد: ${str("title")}`;
    case "notice.removed":
      return `حذف إعلان: ${str("title")}`;
    case "import": {
      const skipped = Array.isArray(d.skipped) ? d.skipped.map(String) : [];
      return `نقل البيانات من نوشن (${str("people")} موظف)${skipped.length ? `. ماتنقلش: ${skipped.join("، ")}` : ""}`;
    }
    default:
      return r.action;
  }
}
