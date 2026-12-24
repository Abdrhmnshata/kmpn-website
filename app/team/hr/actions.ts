"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEmployee, requireManager } from "@/lib/hr/me";
import { HrError, cancelLeave, decideLeave, requestLeave } from "@/lib/hr/store";
import { entitlement } from "@/lib/hr/leave-law";
import { HR_REASON } from "@/lib/hr/labels";
import { LEAVE_TYPES, addDays, today } from "@/lib/hr/types";

/**
 * What the team does on /team/hr. Each action finds the person again from the
 * signed-in account, and the database checks once more that a request is
 * theirs to send, withdraw or answer.
 */

export type HrState = { ok?: boolean; error?: string; message?: string };

function failure(err: unknown): HrState {
  const known = err instanceof HrError ? HR_REASON[err.reason] : undefined;
  if (known) return { error: known };
  console.error("[hr]", err instanceof Error ? err.message : err);
  return { error: "حصل خطأ ومتحفظش. جرّب تاني." };
}

function refresh() {
  revalidatePath("/team/hr", "layout");
  revalidatePath("/admin/hr", "layout");
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function sendLeave(_: HrState, form: FormData): Promise<HrState> {
  const me = await requireEmployee();
  const type = field(form, "type");
  const start = field(form, "start");
  const end = field(form, "end") || start;
  if (!(LEAVE_TYPES as readonly string[]).includes(type)) return { error: "اختار نوع الإجازة." };
  if (!DAY.test(start) || !DAY.test(end)) return { error: "اختار التواريخ." };
  if (end < start) return { error: "تاريخ النهاية قبل البداية." };
  // Sick and casual leave are often written down afterwards; older than a month goes through the director.
  if (start < addDays(today(), -30)) return { error: "التاريخ ده عدّى عليه أكتر من شهر. كلّم الإدارة تسجّله." };

  const p = me.person;
  const due = entitlement(p.allowanceSet, p.start, p.birthday, start, p.contract);
  let id: string;
  try {
    id = await requestLeave(
      { employeeId: p.id, type, start, end, reason: field(form, "reason").slice(0, 2000), allowance: due.days },
      me.actor,
    );
  } catch (err) {
    return failure(err);
  }
  refresh();
  redirect(`/team/hr/requests/${id}`);
}

export async function withdrawLeave(_: HrState, form: FormData): Promise<HrState> {
  const me = await requireEmployee();
  try {
    await cancelLeave(field(form, "leave"), me.actor, me.person.id);
    refresh();
    return { ok: true, message: "الطلب اتسحب." };
  } catch (err) {
    return failure(err);
  }
}

export async function answerRequest(_: HrState, form: FormData): Promise<HrState> {
  const me = await requireManager();
  const answer = field(form, "answer");
  if (answer !== "yes" && answer !== "no") return { error: "اختار موافقة أو رفض." };
  try {
    const became = await decideLeave(field(form, "leave"), answer === "yes", field(form, "reply"), me.actor, me.person.id);
    refresh();
    return {
      ok: true,
      message:
        became === "leave.forwarded"
          ? "وافقت، والطلب راح للمدير العام لأنه بدون مرتب."
          : became === "leave.approved"
            ? "وافقت على الطلب."
            : "الطلب اترفض.",
    };
  } catch (err) {
    return failure(err);
  }
}
