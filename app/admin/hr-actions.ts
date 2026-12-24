"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import {
  CONTRACTS,
  DEPARTMENTS,
  EMPLOYEE_STATUSES,
  LEAVE_TYPES,
  TRANSFERS,
  workingDays,
  type LeaveType,
  type Transfer,
} from "@/lib/hr/types";
import {
  HrError,
  cancelLeave,
  decideLeave,
  importHr,
  listHolidays,
  listPeople,
  markMonthRows,
  prepareMonthRows,
  requestLeave,
  saveEmployeeRow,
  savePayroll,
  setHoliday,
  type Actor,
  type EmployeeInput,
} from "@/lib/hr/store";
import { requirePayroll } from "@/lib/hr/me";
import { HR_REASON, daysLabel, shortDate } from "@/lib/hr/labels";
import type { AdminState } from "./actions";

/**
 * The director's HR changes (and the accountant's, for payroll), written to
 * Supabase. Every action checks who is asking again: a server action is a
 * public POST endpoint.
 */

function failure(err: unknown): AdminState {
  const known = err instanceof HrError ? HR_REASON[err.reason] : undefined;
  if (known) return { error: known };
  console.error("[hr]", err instanceof Error ? err.message : err);
  return { error: "حصل خطأ ومتحفظش. جرّب تاني." };
}

function refresh() {
  revalidatePath("/admin/hr", "layout");
  revalidatePath("/team/hr", "layout");
}

async function director(): Promise<Actor> {
  const { email, name } = await requireAdmin({ strict: true });
  return { email, name };
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const amount = (form: FormData, name: string) => {
  const n = Number(field(form, name).replace(/[,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const isoDay = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
const oneOf = <T extends string>(list: readonly T[], value: string, fallback: T | "" = ""): T | "" =>
  (list as readonly string[]).includes(value) ? (value as T) : fallback;

function employeeFrom(form: FormData): EmployeeInput | string {
  const name = field(form, "name");
  if (!name) return "اكتب الاسم.";
  const email = field(form, "email").toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "الإيميل مش مظبوط.";
  return {
    name,
    position: field(form, "position"),
    department: oneOf(DEPARTMENTS, field(form, "department")),
    status: oneOf(EMPLOYEE_STATUSES, field(form, "status"), "Active"),
    start: isoDay(field(form, "start")),
    birthday: isoDay(field(form, "birthday")),
    phone: field(form, "phone"),
    email,
    salary: Math.max(0, amount(form, "salary")),
    bank: field(form, "bank"),
    allowance: field(form, "allowance") ? Math.max(0, amount(form, "allowance")) : null,
    contract: oneOf(CONTRACTS, field(form, "contract")),
    notes: field(form, "notes"),
    managerId: field(form, "manager") || null,
    accountant: field(form, "accountant") === "1",
  };
}

export async function saveEmployee(_: AdminState, form: FormData): Promise<AdminState> {
  const by = await director();
  const input = employeeFrom(form);
  if (typeof input === "string") return { error: input };
  const id = field(form, "id");
  try {
    await saveEmployeeRow(id || null, input, by);
    refresh();
    return { ok: true, message: id ? "اتحفظ." : `${input.name} اتضاف للفريق.` };
  } catch (err) {
    return failure(err);
  }
}

export async function addLeave(_: AdminState, form: FormData): Promise<AdminState> {
  const by = await director();
  const start = isoDay(field(form, "start"));
  const end = isoDay(field(form, "end")) ?? start;
  const type = oneOf(LEAVE_TYPES, field(form, "type"), "Annual") as LeaveType;
  if (!start || !end) return { error: "اختار تاريخ البداية." };
  if (end < start) return { error: "تاريخ النهاية قبل البداية." };
  const approve = field(form, "approve") === "1";
  try {
    const [people, holidays] = await Promise.all([listPeople(), listHolidays()]);
    const person = people.find((p) => p.id === field(form, "employee"));
    if (!person) return { error: "اختار الموظف." };
    await requestLeave(
      { employeeId: person.id, type, start, end, reason: field(form, "reason"), allowance: null },
      by,
      { approve },
    );
    refresh();
    return {
      ok: true,
      message: `اتسجّلت ${daysLabel(workingDays(start, end, holidays))} لـ ${person.name}${approve ? " وموافَق عليها" : ""}.`,
    };
  } catch (err) {
    return failure(err);
  }
}

export async function answerLeave(_: AdminState, form: FormData): Promise<AdminState> {
  const by = await director();
  const id = field(form, "leave");
  const status = field(form, "status");
  if (!id || (status !== "Approved" && status !== "Rejected")) return { error: "اختار موافقة أو رفض." };
  try {
    await decideLeave(id, status === "Approved", field(form, "reply"), by, "director");
    refresh();
    return { ok: true, message: status === "Approved" ? "اتوافق عليها." : "اترفضت." };
  } catch (err) {
    return failure(err);
  }
}

/** Cancels an approved leave: its days go back to the balance. */
export async function undoLeave(_: AdminState, form: FormData): Promise<AdminState> {
  const by = await director();
  try {
    await cancelLeave(field(form, "leave"), by, "director");
    refresh();
    return { ok: true, message: "اتلغت." };
  } catch (err) {
    return failure(err);
  }
}

export async function saveHoliday(_: AdminState, form: FormData): Promise<AdminState> {
  const by = await director();
  const day = isoDay(field(form, "day"));
  const remove = field(form, "remove") === "1";
  const name = field(form, "name").slice(0, 120);
  if (!day) return { error: "اختار اليوم." };
  if (!remove && !name) return { error: "اكتب اسم الإجازة." };
  try {
    const changed = await setHoliday(day, remove ? null : name, by);
    refresh();
    const counted = changed ? ` واتحسب من جديد ${changed} طلب.` : "";
    return { ok: true, message: `${shortDate(day)} ${remove ? "اتشال" : "اتضاف"}.${counted}` };
  } catch (err) {
    return failure(err);
  }
}

/** The one-time copy from Notion; the database refuses it once anyone is on the team. */
export async function importFromNotion(): Promise<AdminState> {
  const by = await director();
  try {
    const { readNotionHr } = await import("@/lib/hr/notion");
    const { data, skipped } = await readNotionHr();
    if (!data.people.length) return { error: "نوشن رجّع قايمة فاضية. مفيش حاجة اتنقلت." };
    const n = await importHr({ ...data, skipped }, by);
    // No refresh here: it would take the form away, and with it the list of
    // what was not copied. The form links to the filled pages instead.
    return {
      ok: true,
      message:
        `اتنقل ${n.people} موظف و${n.leaves} إجازة و${n.payroll} سطر مرتب.` +
        (skipped.length ? ` ماتنقلش: ${skipped.join("، ")}.` : ""),
    };
  } catch (err) {
    return failure(err);
  }
}

/* ------------------------------------------------------------ payroll ---- */

export async function prepareMonth(_: AdminState, form: FormData): Promise<AdminState> {
  const by = await requirePayroll();
  const month = field(form, "month");
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "الشهر مش مظبوط." };
  try {
    const n = await prepareMonthRows(month, by);
    refresh();
    return { ok: true, message: n ? `اتجهّز ${n} سطر مرتب.` : "كل الفريق متجهّز في الشهر ده بالفعل." };
  } catch (err) {
    return failure(err);
  }
}

export async function savePayrollRow(_: AdminState, form: FormData): Promise<AdminState> {
  const by = await requirePayroll();
  const id = field(form, "row");
  if (!id) return { error: "السطر ده مش موجود." };
  try {
    await savePayroll(
      id,
      {
        bonus: Math.max(0, amount(form, "bonus")),
        overtime: Math.max(0, amount(form, "overtime")),
        penaltyDays: Math.max(0, amount(form, "penaltyDays")),
        deductions: Math.max(0, amount(form, "deductions")),
        transfer: (oneOf(TRANSFERS, field(form, "transfer"), "Not started") || "Not started") as Transfer,
        final: field(form, "final") === "1",
        notes: field(form, "notes"),
        // Only a form that shows these sends them; otherwise they stay as they are.
        ...(form.has("unpaidDays") ? { unpaidDays: Math.max(0, amount(form, "unpaidDays")) } : {}),
        ...(form.has("insurance") ? { insurance: Math.max(0, amount(form, "insurance")) } : {}),
        ...(form.has("tax") ? { tax: Math.max(0, amount(form, "tax")) } : {}),
      },
      by,
    );
    refresh();
    return { ok: true, message: "اتحفظ." };
  } catch (err) {
    return failure(err);
  }
}

/** Marks every row of a month as transferred (or submitted to the bank). */
export async function markMonth(_: AdminState, form: FormData): Promise<AdminState> {
  const by = await requirePayroll();
  const transfer = (oneOf(TRANSFERS, field(form, "transfer")) || "Done") as Transfer;
  try {
    const n = await markMonthRows(field(form, "month"), transfer, by);
    refresh();
    return { ok: true, message: n ? `اتعلّم على ${n} سطر.` : "كله متعلّم عليه بالفعل." };
  } catch (err) {
    return failure(err);
  }
}
