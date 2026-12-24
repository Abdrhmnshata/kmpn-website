"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import { hrSnapshot } from "@/lib/hr/data";
import { dayOf, field, isDay, isFilePath, isMonth, isTime, num, type ActState } from "@/lib/hr/form";
import { ALERT_METRIC, ASSET_STATUS, DOC_KIND, HR_REASON, monthLabel } from "@/lib/hr/labels";
import { missingIn } from "@/lib/hr/letters";
import { requirePayroll } from "@/lib/hr/me";
import {
  FILE_MAX,
  FILE_TYPES,
  addDocument,
  addItem,
  answerAsk,
  ask,
  closeLoan,
  deleteFile,
  endItem,
  fileSize,
  fillMonthRows,
  issueLetter,
  listDetails,
  listItems,
  listLoans,
  listPenalties,
  listRequests,
  listRules,
  lockMonth,
  moveAsset,
  removeDocument,
  saveAsset,
  saveDetails,
  saveRules,
  saveTemplate,
  setAttendance,
  setNotice,
  setPenalty,
  undoPenalty,
  uploadUrl,
  voidLetter,
  type Asset,
} from "@/lib/hr/more";
import { visitorIp } from "@/lib/hr/network";
import { fillMonth } from "@/lib/hr/pay";
import { ALERT_METRICS, CLOCK_METHODS, type Alert, type ClockMethod, type Rules, type Tier } from "@/lib/hr/rules";
import { HrError, listPeople, prepareMonthRows, type Actor } from "@/lib/hr/store";
import { thisMonth, today } from "@/lib/hr/types";

/** The director's changes in HR's later phases; those marked so are the accountant's too. */

function failure(err: unknown): ActState {
  const known = err instanceof HrError ? HR_REASON[err.reason] : undefined;
  if (known) return { error: known };
  console.error("[hr]", err instanceof Error ? err.message : err);
  return { error: "حصل خطأ ومتحفظش. جرّب تاني." };
}

async function run(work: () => Promise<string>): Promise<ActState> {
  try {
    const message = await work();
    revalidatePath("/admin/hr", "layout");
    revalidatePath("/team/hr", "layout");
    return { ok: true, message };
  } catch (err) {
    return failure(err);
  }
}

async function director(): Promise<Actor> {
  const { email, name } = await requireAdmin({ strict: true });
  return { email, name };
}

/* ----------------------------------------------------------- settings ---- */

function tiers(form: FormData, name: string): Tier[] {
  const out: Tier[] = [];
  for (let i = 0; i < 5; i++) {
    const from = num(form, `${name}From${i}`);
    const days = num(form, `${name}Days${i}`);
    if (from !== null && days !== null && from > 0 && days > 0) out.push({ from: Math.round(from), days: Math.min(5, days) });
  }
  return out.sort((a, b) => a.from - b.from);
}

export async function saveSettings(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const text = (name: string) => field(form, name).slice(0, 300);
  const at = (name: string, fallback: number, max: number) => Math.min(max, Math.max(0, num(form, name) ?? fallback));
  const method = field(form, "method") as ClockMethod;
  const from = dayOf(form, "from") ?? today();
  const start = field(form, "start");
  const end = field(form, "end");
  if (!CLOCK_METHODS.includes(method)) return { error: "اختار طريقة تسجيل الحضور." };
  if (!isTime(start) || !isTime(end) || end <= start) return { error: "مواعيد الشغل مش مظبوطة." };
  const lat = num(form, "lat");
  const lng = num(form, "lng");
  const ips = field(form, "ips").split(/[\s,،]+/).filter((x) => /^[0-9a-f.:]{3,45}$/i.test(x)).slice(0, 10);
  if (method === "place" && (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180)) return { error: "حدد موقع المكتب الأول." };
  if (method === "network" && !ips.length) return { error: "حدد شبكة المكتب الأول." };
  const rules: Rules = {
    company: { ar: text("companyAr"), en: text("companyEn"), signatory: text("signatory"), signatoryEn: text("signatoryEn"), address: text("address") },
    clock: { method, ips, lat, lng, radius: Math.max(30, at("radius", 150, 5000)) },
    start,
    end,
    late: tiers(form, "late"),
    early: tiers(form, "early"),
    absent: at("absent", 1, 5),
    missingOut: at("missingOut", 0, 5),
    cap: at("cap", 5, 5),
    permission: at("permission", 4, 60) * 60,
    overtime: Math.max(1, at("overtime", 1.35, 5)),
    overtimeOff: Math.max(1, at("overtimeOff", 2, 5)),
    tax: field(form, "tax") === "auto" ? "auto" : "manual",
    insurance: { rate: num(form, "insRate"), min: num(form, "insMin"), max: num(form, "insMax") },
    papers: form.getAll("papers").map(String).filter((k) => DOC_KIND[k]),
    alerts: ALERT_METRICS.flatMap((metric): Alert[] => {
      const value = num(form, `alert-${metric}`);
      return value && value > 0 && ALERT_METRIC[metric] ? [{ metric, value }] : [];
    }),
  };
  return run(async () => {
    await saveRules(rules, from, by);
    return "الإعدادات اتحفظت.";
  });
}

/** The address this visit came from, for «شبكة المكتب». */
export async function myNetwork(): Promise<string> {
  await director();
  return visitorIp(await headers());
}

/* ------------------------------------------------------------- person ---- */

export async function saveOfficial(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const nationalId = field(form, "nationalId").replace(/\s/g, "");
  if (nationalId && !/^\d{14}$/.test(nationalId)) return { error: "الرقم القومي 14 رقم." };
  const wage = num(form, "insuredWage");
  if (wage !== null && wage < 0) return { error: "الأجر التأميني مش مظبوط." };
  const clocks = field(form, "clocks");
  return run(async () => {
    await saveDetails(
      {
        employeeId: field(form, "employee"),
        nationalId,
        insuranceNo: field(form, "insuranceNo").slice(0, 40),
        insuredWage: wage,
        end: dayOf(form, "end"),
        clocks: clocks === "yes" || clocks === "no" ? clocks : "",
      },
      by,
    );
    return "اتحفظ.";
  });
}

export async function staffUpload(type: string, size: number, employeeId = ""): Promise<{ path: string; url: string } | { error: string }> {
  await director();
  if (!FILE_TYPES[type]) return { error: "الملف لازم يبقى PDF أو صورة." };
  if (!(size > 0) || size > FILE_MAX) return { error: "أقصى حجم للملف 10 ميجا." };
  try {
    if (!(await listPeople()).some((p) => p.id === employeeId)) return { error: "اختار الموظف." };
    return await uploadUrl(employeeId, type);
  } catch (err) {
    return { error: failure(err).error! };
  }
}

export async function addStaffDocument(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const employeeId = field(form, "employee");
  const kind = field(form, "kind");
  const path = field(form, "path");
  if (!DOC_KIND[kind]) return { error: "اختار نوع المستند." };
  if (!isFilePath(path, employeeId)) return { error: "ارفع الملف الأول." };
  return run(async () => {
    const size = await fileSize(path);
    if (size === null) throw new HrError("failed", "file not uploaded");
    await addDocument(employeeId, { kind, name: field(form, "name").slice(0, 200) || DOC_KIND[kind], path, size, expires: dayOf(form, "expires") }, by);
    return "المستند اتضاف.";
  });
}

export async function deleteDocument(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  return run(async () => {
    const path = await removeDocument(field(form, "id"), by);
    // The row is gone either way; a file that stays behind can be opened by nobody.
    await deleteFile(path).catch((err) => console.error("[hr] file left behind:", err.message));
    return "اتحذف.";
  });
}

/* ------------------------------------------------------------ letters ---- */

export async function saveLetterTemplate(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const title = field(form, "title").slice(0, 120);
  const body = field(form, "body").slice(0, 8000);
  if (!title || !body) return { error: "اكتب العنوان والنص." };
  return run(async () => {
    await saveTemplate(
      field(form, "id") || null,
      { title, body, lang: field(form, "lang") === "en" ? "en" : "ar", requestable: field(form, "requestable") === "1", active: field(form, "active") === "1" },
      by,
    );
    return "القالب اتحفظ.";
  });
}

export async function issue(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const title = field(form, "title").slice(0, 120);
  const body = field(form, "body").slice(0, 8000);
  if (!title || !body) return { error: "اكتب العنوان والنص." };
  const missing = missingIn(body);
  if (missing.length) return { error: `الخطاب ناقصه: ${missing.join("، ")}.` };
  return run(async () => {
    await issueLetter(
      {
        employeeId: field(form, "employee"),
        requestId: field(form, "request") || null,
        lang: field(form, "lang") === "en" ? "en" : "ar",
        title,
        body,
        issuedOn: dayOf(form, "issuedOn") ?? today(),
      },
      by,
    );
    return "الخطاب صدر، وظهر للموظف في صفحته.";
  });
}

export async function cancelLetter(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  return run(async () => {
    await voidLetter(field(form, "id"), by);
    return "الخطاب اتلغى.";
  });
}

/* ----------------------------------------------- requests, attendance ---- */

export async function answerRequestAsDirector(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const answer = field(form, "answer");
  if (answer !== "yes" && answer !== "no") return { error: "اختار موافقة أو رفض." };
  return run(async () => {
    const became = await answerAsk(field(form, "id"), answer === "yes", field(form, "reply"), by, "director");
    return became === "request.approved" ? "اتوافق عليه." : "اترفض.";
  });
}

export async function writeAttendance(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const day = dayOf(form, "day");
  const start = field(form, "in");
  const end = field(form, "out");
  if (!day) return { error: "اختار اليوم." };
  if (!isTime(start) || (end && !isTime(end))) return { error: "اكتب وقت الحضور." };
  return run(async () => {
    await setAttendance(field(form, "employee"), day, start, end, by);
    return "الحضور اتسجّل.";
  });
}

export async function decidePenalty(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const day = dayOf(form, "day");
  const area = field(form, "area");
  const status = field(form, "answer") === "no" ? "Waived" : "Approved";
  const days = num(form, "days");
  if (!day || !["late", "early", "absent", "missing_out", "manual"].includes(area)) return { error: "اختار اليوم." };
  if (days === null || days < 0 || days > 5) return { error: "الجزاء من صفر لـ 5 أيام." };
  return run(async () => {
    await setPenalty(
      { employeeId: field(form, "employee"), day, area, minutes: num(form, "minutes") ?? 0, days: status === "Waived" ? 0 : days, status, reason: field(form, "reason") },
      by,
    );
    return status === "Approved" ? "اتعتمد." : "اتعفى.";
  });
}

export async function reopenPenalty(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  return run(async () => {
    await undoPenalty(field(form, "id"), by);
    return "رجع من غير قرار.";
  });
}

/* ------------------------------------------------------------ payroll ---- */

/** Accountant too. */
export async function addPayItem(_: ActState, form: FormData): Promise<ActState> {
  const by = await requirePayroll();
  const kind = field(form, "kind");
  const label = field(form, "label").slice(0, 120);
  const amount = num(form, "amount");
  const month = field(form, "month");
  if (!["bonus", "allowance", "deduction", "expense"].includes(kind)) return { error: "اختار النوع." };
  if (!label) return { error: "اكتب السبب." };
  if (!amount || amount <= 0) return { error: "اكتب المبلغ." };
  if (!isMonth(month)) return { error: "اختار الشهر." };
  return run(async () => {
    await addItem(field(form, "employee"), { kind, label, amount: Math.round(amount * 100) / 100, month, monthly: field(form, "monthly") === "1" }, by);
    return "البند اتضاف. دوس «احسب من النظام» علشان يدخل المرتب.";
  });
}

/** Accountant too. */
export async function stopPayItem(_: ActState, form: FormData): Promise<ActState> {
  const by = await requirePayroll();
  const month = field(form, "month");
  if (!isMonth(month)) return { error: "اختار الشهر." };
  return run(async () => {
    await endItem(field(form, "id"), month, by);
    return "اتشال.";
  });
}

export async function giveLoan(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const amount = num(form, "amount");
  const installments = num(form, "installments");
  const month = field(form, "month");
  if (!amount || amount <= 0) return { error: "اكتب المبلغ." };
  if (!installments || !Number.isInteger(installments) || installments < 1 || installments > 60) return { error: "عدد الأقساط من 1 لـ 60." };
  if (!isMonth(month) || month < thisMonth()) return { error: "اختار أول شهر خصم." };
  return run(async () => {
    const id = await ask(
      {
        employeeId: field(form, "employee"),
        kind: "loan",
        day: null,
        data: { amount: Math.round(amount), installments, start_month: month },
        reason: field(form, "reason").slice(0, 2000),
        limit: 0,
      },
      by,
    );
    await answerAsk(id, true, "", by, "director");
    return "السلفة اتسجّلت.";
  });
}

export async function endLoan(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  return run(async () => {
    await closeLoan(field(form, "id"), by);
    return "السلفة اتقفلت، ومفيش أقساط تاني هتتخصم.";
  });
}

/** Accountant too: puts attendance, requests, loans and named items on the month's open lines. */
export async function calculateMonth(_: ActState, form: FormData): Promise<ActState> {
  const by = await requirePayroll();
  const month = field(form, "month");
  if (!isMonth(month)) return { error: "الشهر مش مظبوط." };
  return run(async () => {
    await prepareMonthRows(month, by);
    const [hr, details, items, loans, penalties, requests, versions] = await Promise.all([
      hrSnapshot(),
      listDetails(),
      listItems(),
      listLoans(),
      listPenalties(),
      listRequests(),
      listRules(),
    ]);
    // A list that could not be read would quietly wipe what is on the lines.
    if (hr.errors.length) throw new HrError("failed", `could not read: ${hr.errors.join(", ")}`);
    const lines = fillMonth({
      month,
      rows: hr.payroll.filter((r) => r.month === month),
      payroll: hr.payroll,
      team: hr.team,
      clocks: (id) => details.get(id)?.clocks ?? "",
      insuredWage: (id) => details.get(id)?.insuredWage ?? null,
      items,
      loans,
      leaves: hr.leaves,
      holidays: hr.holidays,
      penalties,
      requests,
      versions,
    });
    const n = lines.length ? await fillMonthRows(month, lines, by) : 0;
    return n ? `اتحسب ${n} سطر.` : "كل السطور نهائية، مفيش حاجة اتغيّرت.";
  });
}

export async function closeMonth(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const month = field(form, "month");
  if (!isMonth(month)) return { error: "الشهر مش مظبوط." };
  if (month > thisMonth()) return { error: "الشهر ده لسه ما بدأش." };
  return run(async () => {
    await lockMonth(month, by);
    return `مرتبات ${monthLabel(month)} اتقفلت، وظهرت لكل موظف في صفحته.`;
  });
}

/* ------------------------------------------------------------- assets ---- */

export async function saveAssetForm(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const text = (name: string) => field(form, name).slice(0, 200);
  const status = field(form, "status");
  if (!text("name")) return { error: "اكتب اسم الأصل." };
  return run(async () => {
    await saveAsset(
      field(form, "id") || null,
      {
        name: text("name"),
        kind: text("kind"),
        brand: text("brand"),
        model: text("model"),
        serial: text("serial"),
        status: (ASSET_STATUS[status] ? status : "Available") as Asset["status"],
        bought: dayOf(form, "bought"),
        notes: text("notes"),
      },
      by,
    );
    return "الأصل اتحفظ.";
  });
}

export async function handAsset(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const back = field(form, "answer") === "back";
  const employee = field(form, "employee");
  if (!back && !employee) return { error: "اختار الموظف." };
  return run(async () => {
    await moveAsset(field(form, "asset"), back ? null : employee, dayOf(form, "day") ?? today(), field(form, "note").slice(0, 300), by);
    return back ? "الأصل رجع." : "الأصل اتسلّم.";
  });
}

/* ------------------------------------------------------------ notices ---- */

export async function saveNotice(_: ActState, form: FormData): Promise<ActState> {
  const by = await director();
  const id = field(form, "id") || null;
  const title = field(form, "title").slice(0, 160);
  if (!title) return { error: "اكتب عنوان الإعلان." };
  const until = field(form, "until");
  return run(async () => {
    await setNotice({ id, title, body: field(form, "body").slice(0, 2000), until: isDay(until) ? until : null }, by);
    return id ? "الإعلان اتشال." : "الإعلان ظهر للفريق.";
  });
}
