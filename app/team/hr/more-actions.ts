"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { isTracked } from "@/lib/hr/attendance";
import { dayOf, field, isFilePath, isMonth, isTime, num, type ActState } from "@/lib/hr/form";
import { DOC_KIND, HR_REASON } from "@/lib/hr/labels";
import { requireEmployee, requireManager, type Me } from "@/lib/hr/me";
import {
  FILE_MAX,
  FILE_TYPES,
  addDocument,
  answerAsk,
  ask,
  clock,
  currentRules,
  fileSize,
  listDetails,
  listTemplates,
  uploadUrl,
  withdrawAsk,
} from "@/lib/hr/more";
import { metres } from "@/lib/hr/rules";
import { HrError, listLeaves } from "@/lib/hr/store";
import { leaveOn } from "@/lib/hr/team";
import { sameNetwork, visitorIp } from "@/lib/hr/network";
import { addDays, thisMonth, today } from "@/lib/hr/types";

/** What people do for themselves on /team/hr beyond leaves, and their manager's answers. Each finds the person again from the signed-in account. */

function failure(err: unknown): ActState {
  const known = err instanceof HrError ? HR_REASON[err.reason] : undefined;
  if (known) return { error: known };
  console.error("[hr]", err instanceof Error ? err.message : err);
  return { error: "حصل خطأ ومتحفظش. جرّب تاني." };
}

function refresh() {
  revalidatePath("/team/hr", "layout");
  revalidatePath("/admin/hr", "layout");
}

export async function clockNow(_: ActState, form: FormData): Promise<ActState> {
  const me = await requireEmployee();
  const out = field(form, "dir") === "out";
  try {
    const [rules, details, leaves] = await Promise.all([currentRules(), listDetails(), listLeaves()]);
    const c = rules.clock;
    if (c.method === "off" || !isTracked(me.person, details.get(me.person.id)?.clocks)) return { error: "تسجيل الحضور مش مفتوح لحسابك." };
    let checked = "";
    if (leaveOn(leaves, me.person.id, today())?.type === "Remote") checked = "home";
    else if (c.method === "network") {
      const ip = visitorIp(await headers());
      if (!c.ips.some((x) => sameNetwork(x, ip))) return { error: "لازم تكون على شبكة المكتب. لو شغال من البيت، ابعت طلب «شغل من البيت» الأول." };
      checked = "network";
    } else if (c.method === "place") {
      const lat = num(form, "lat");
      const lng = num(form, "lng");
      if (lat === null || lng === null) return { error: "اسمح للمتصفح يعرف موقعك وجرّب تاني." };
      if (c.lat === null || c.lng === null) return { error: "موقع المكتب لسه متحددش. كلّم الإدارة." };
      const far = metres(lat, lng, c.lat, c.lng);
      // Only the answer is kept, never where the person was.
      if (far > c.radius) return { error: `انت على بُعد حوالي ${far > 1000 ? `${(far / 1000).toFixed(1)} كم` : `${Math.round(far)} متر`} من المكتب.` };
      checked = "place";
    }
    await clock(me.person.id, out, checked, me.actor);
    refresh();
    return { ok: true, message: out ? "انصرافك اتسجّل." : "حضورك اتسجّل." };
  } catch (err) {
    return failure(err);
  }
}

/** What each kind of request must hold; a string is what is wrong with it. */
async function readRequest(kind: string, form: FormData, me: Me): Promise<{ day: string | null; data: Record<string, unknown> } | string> {
  const day = dayOf(form, "day");
  const now = today();
  const between = (from: string, to: string) => day && day >= from && day <= to;
  switch (kind) {
    case "correction": {
      const start = field(form, "in");
      const end = field(form, "out");
      if (!between(addDays(now, -31), now)) return "اختار يوم من آخر شهر.";
      if (!isTime(start) || (end && !isTime(end))) return "اكتب وقت الحضور والانصراف.";
      if (end && end <= start) return "الانصراف لازم يبقى بعد الحضور.";
      if (!field(form, "reason")) return "اكتب سبب التصحيح.";
      return { day, data: { in: start, out: end } };
    }
    case "permission": {
      const rules = await currentRules();
      const minutes = num(form, "minutes");
      const when = field(form, "when") === "early" ? "early" : "late";
      if (!between(addDays(now, -7), addDays(now, 60))) return "اختار اليوم.";
      if (!minutes || minutes < 15 || minutes > rules.permission) return `مدة الإذن من 15 دقيقة لحد ${rules.permission} دقيقة.`;
      return { day, data: { when, minutes: Math.round(minutes) } };
    }
    case "overtime": {
      const hours = num(form, "hours");
      if (!between(addDays(now, -31), now)) return "اختار يوم من آخر شهر.";
      if (!hours || hours < 0.5 || hours > 12) return "اكتب عدد الساعات، من نص ساعة لـ 12.";
      if (!field(form, "reason")) return "اكتب اشتغلت على إيه.";
      return { day, data: { minutes: Math.round(hours * 60) } };
    }
    case "expense": {
      const amount = num(form, "amount");
      const label = field(form, "label").slice(0, 120);
      const path = field(form, "path");
      if (!label) return "اكتب المصاريف دي على إيه.";
      if (!amount || amount <= 0 || amount > 1_000_000) return "اكتب المبلغ.";
      if (path && (!isFilePath(path, me.person.id) || (await fileSize(path)) === null)) return "الإيصال ما اترفعش. ارفعه تاني.";
      return { day: null, data: { label, amount: Math.round(amount * 100) / 100, path } };
    }
    case "loan": {
      const amount = num(form, "amount");
      const installments = num(form, "installments");
      const start = field(form, "month");
      if (!amount || amount <= 0 || amount > 10_000_000) return "اكتب المبلغ.";
      if (!installments || !Number.isInteger(installments) || installments < 1 || installments > 60) return "عدد الأقساط من 1 لـ 60.";
      if (!isMonth(start) || start < thisMonth()) return "اختار أول شهر خصم.";
      return { day: null, data: { amount: Math.round(amount), installments, start_month: start } };
    }
    case "letter": {
      const template = (await listTemplates()).find((t) => t.id === field(form, "template") && t.active && t.requestable);
      const to = field(form, "destination").slice(0, 200);
      if (!template) return "اختار الخطاب.";
      if (!to) return "اكتب الجهة اللي هتقدّم لها الخطاب.";
      return { day: null, data: { template: template.id, title: template.title, destination: to } };
    }
    default:
      return "اختار نوع الطلب.";
  }
}

export async function sendRequest(_: ActState, form: FormData): Promise<ActState> {
  const me = await requireEmployee();
  const kind = field(form, "kind");
  try {
    const r = await readRequest(kind, form, me);
    if (typeof r === "string") return { error: r };
    const { permission } = await currentRules();
    await ask({ employeeId: me.person.id, kind, ...r, reason: field(form, "reason").slice(0, 2000), limit: permission }, me.actor);
    refresh();
    return { ok: true, message: "الطلب اتبعت." };
  } catch (err) {
    return failure(err);
  }
}

export async function withdrawRequest(_: ActState, form: FormData): Promise<ActState> {
  const me = await requireEmployee();
  try {
    await withdrawAsk(field(form, "id"), me.person.id, me.actor);
    refresh();
    return { ok: true, message: "الطلب اتسحب." };
  } catch (err) {
    return failure(err);
  }
}

export async function answerTeamRequest(_: ActState, form: FormData): Promise<ActState> {
  const me = await requireManager();
  const answer = field(form, "answer");
  if (answer !== "yes" && answer !== "no") return { error: "اختار موافقة أو رفض." };
  try {
    const became = await answerAsk(field(form, "id"), answer === "yes", field(form, "reply"), me.actor, me.person.id);
    refresh();
    return {
      ok: true,
      message: became === "request.forwarded" ? "وافقت، والطلب راح للمدير العام." : became === "request.approved" ? "وافقت." : "اترفض.",
    };
  } catch (err) {
    return failure(err);
  }
}

/** Somewhere to send one file for myself. */
export async function myUpload(type: string, size: number): Promise<{ path: string; url: string } | { error: string }> {
  const me = await requireEmployee();
  if (!FILE_TYPES[type]) return { error: "الملف لازم يبقى PDF أو صورة." };
  if (!(size > 0) || size > FILE_MAX) return { error: "أقصى حجم للملف 10 ميجا." };
  try {
    return await uploadUrl(me.person.id, type);
  } catch (err) {
    return { error: failure(err).error! };
  }
}

export async function addMyDocument(_: ActState, form: FormData): Promise<ActState> {
  const me = await requireEmployee();
  const kind = field(form, "kind");
  const path = field(form, "path");
  if (!DOC_KIND[kind]) return { error: "اختار نوع المستند." };
  if (!isFilePath(path, me.person.id)) return { error: "ارفع الملف الأول." };
  try {
    const size = await fileSize(path);
    if (size === null) return { error: "الملف ما اترفعش. ارفعه تاني." };
    await addDocument(me.person.id, { kind, name: field(form, "name").slice(0, 200) || DOC_KIND[kind], path, size, expires: dayOf(form, "expires") }, me.actor);
    refresh();
    return { ok: true, message: "المستند اتضاف لملفك." };
  } catch (err) {
    return failure(err);
  }
}
