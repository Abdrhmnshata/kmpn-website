"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/creative/AccountForms";
import { problemText } from "@/components/creative/problems";
import type { SyncState } from "@/components/creative/SyncButton";
import { requireAdmin } from "@/lib/admin/auth";
import { CREATIVE } from "@/lib/solutions/registry";
import { requireSolution } from "@/lib/solutions/team";
import { clientChoices } from "@/lib/solutions/clients";
import { MetaError, listMetaAccounts } from "@/lib/creative/meta";
import { accountBySlug, loadCreativeDays } from "@/lib/creative/report";
import { StoreError, store } from "@/lib/creative/store";
import { syncAccount } from "@/lib/creative/sync";
import { addDays, isDay, yesterdayIn, type DayTotals } from "@/lib/creative/types";
import { fmtDay } from "@/lib/creative/verdict";

const PATH = "/team/solutions/creative-reporting";
/** Under the page's maxDuration (60 s), with room to answer. */
const SYNC_MS = 45_000;
/** Meta keeps about three years of daily numbers. */
const MAX_HISTORY_DAYS = 36 * 30;

const words = (form: FormData, name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max);

function readGoals(form: FormData): { target: number | null; floor: number | null } | { error: string } {
  const read = (name: string) => {
    const v = words(form, name, 12);
    if (!v) return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 && n <= 100 ? n : NaN;
  };
  const [target, floor] = [read("target"), read("floor")];
  if (Number.isNaN(target) || Number.isNaN(floor)) return { error: "العائد لازم يكون رقم أكبر من صفر، ولحد 100." };
  if (floor && !target) return { error: "حدّد العائد المستهدف الأول." };
  if (floor && target && floor > target) return { error: "الحد الأدنى لازم يكون أقل من المستهدف أو زيه." };
  return { target, floor };
}

/** The picked client's id, null for none; false when it is not one of the clients. */
async function readClient(form: FormData): Promise<string | null | false> {
  const id = words(form, "customer", 40);
  if (!id) return null;
  return (await clientChoices()).some((c) => c.id === id) ? id : false;
}

/** A new ad account. The director only; the account must be one the Meta token really reads. */
export async function addAccount(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin({ strict: true });
  const name = words(form, "name", 60);
  const slug = words(form, "slug", 40).toLowerCase();
  const since = words(form, "since", 10);
  const goals = readGoals(form);
  if (!name) return { error: "اكتب اسم العميل." };
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) return { error: "الاسم في الرابط: حروف إنجليزي صغيرة وأرقام وشرطة بس." };
  if ("error" in goals) return goals;
  try {
    const account = (await listMetaAccounts()).find((a) => a.metaId === form.get("meta"));
    if (!account) return { error: "الحساب ده مش ظاهر للتوكن. اختار من القايمة." };
    const customerId = await readClient(form);
    if (customerId === false) return { error: "العميل ده مش موجود في KC. حدّث الصفحة." };
    const last = yesterdayIn(account.timezone);
    if (!isDay(since) || since > last || since < addDays(last, -MAX_HISTORY_DAYS)) {
      return { error: "اختار يوم بداية في آخر 3 سنين، وقبل النهارده." };
    }
    await store().addAccount({ slug, name, metaId: account.metaId, currency: account.currency, timezone: account.timezone, ...goals, firstDay: since, customerId });
  } catch (err) {
    if (err instanceof MetaError) return { error: problemText(err.reason) };
    if (err instanceof StoreError && err.reason === "duplicate") return { error: "الحساب أو الاسم في الرابط موجود قبل كده." };
    console.error("[creative] add:", err instanceof Error ? err.message : err);
    return { error: "حصل خطأ والحساب متضافش. جرّب تاني." };
  }
  revalidatePath(PATH);
  return { ok: true, message: `اتضاف ${name}. افتحه ودوس «هات الأرقام من ميتا».` };
}

/** The account's goals. The director only. */
export async function saveGoals(slug: string, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin({ strict: true });
  const goals = readGoals(form);
  if ("error" in goals) return goals;
  try {
    const account = await accountBySlug(slug);
    if (!account) return { error: "الحساب ده مش موجود." };
    const customerId = await readClient(form);
    if (customerId === false) return { error: "العميل ده مش موجود في KC. حدّث الصفحة." };
    await store().patchAccount(account.id, { ...goals, customerId });
  } catch (err) {
    console.error("[creative] goals:", err instanceof Error ? err.message : err);
    return { error: "حصل خطأ ومتحفظش. جرّب تاني." };
  }
  revalidatePath(PATH, "layout");
  return { ok: true, message: "اتحفظ." };
}

/** One round of the sync, for anyone given this solution; the button calls again while there is more. */
export async function syncNow(slug: string): Promise<SyncState> {
  await requireSolution(CREATIVE, `${PATH}/${slug}`);
  const account = await accountBySlug(slug);
  if (!account) return { ok: false, more: false, message: "الحساب ده مش موجود." };
  const r = await syncAccount(account, Date.now() + SYNC_MS);
  revalidatePath(PATH, "layout");
  if (!r.ok) return { ok: false, more: false, message: problemText(r.reason ?? "failed") };
  if (!r.more) return { ok: true, more: false, message: "كل الأرقام اتحدّثت." };
  const held = (await accountBySlug(slug))?.loadedFrom;
  return { ok: true, more: true, message: held ? `وصلنا لـ ${fmtDay(held)}، ولسه بنكمّل. سيب الصفحة مفتوحة.` : "لسه بنكمّل…" };
}

const readIds = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((id) => typeof id === "string" && /^\d{1,30}$/.test(id)).slice(0, 500) : [];

/** One creative's days, for its window. */
export async function creativeDays(slug: string, from: string, to: string, adIds: string[]): Promise<DayTotals[] | null> {
  await requireSolution(CREATIVE, `${PATH}/${slug}`);
  const ids = readIds(adIds);
  if (!isDay(from) || !isDay(to) || !ids.length) return null;
  const account = await accountBySlug(slug);
  return account ? loadCreativeDays(account.id, from, to, ids) : null;
}

/** The days of up to 8 rows of a report, for its lines. */
export async function creativeSeries(slug: string, from: string, to: string, groups: string[][]): Promise<DayTotals[][] | null> {
  await requireSolution(CREATIVE, `${PATH}/${slug}`);
  const rows = Array.isArray(groups) ? groups.slice(0, 8).map(readIds) : [];
  if (!isDay(from) || !isDay(to)) return null;
  const account = await accountBySlug(slug);
  return account ? Promise.all(rows.map((ids) => (ids.length ? loadCreativeDays(account.id, from, to, ids) : []))) : null;
}
