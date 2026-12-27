"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import { adminSnapshot } from "@/lib/admin/data";
import { clientHref, listSolutions } from "@/lib/solutions/registry";
import { SHARES_TAG, bare, isId, setShares } from "@/lib/solutions/shares";

export type ShareState = { ok?: boolean; error?: string; message?: string };

/** Which clients may open a solution. The director only. */
export async function shareSolution(_: ShareState, form: FormData): Promise<ShareState> {
  const me = await requireAdmin({ strict: true });
  const id = String(form.get("solution") ?? "");
  const picked = [...new Set(form.getAll("client").map(String))];
  if (!isId(id) || !picked.every(isId)) return { error: "الطلب مش واضح. حدّث الصفحة." };
  try {
    const [{ solutions }, { clients }] = await Promise.all([listSolutions(), adminSnapshot({ signups: false, tickets: false })]);
    const solution = solutions.find((s) => s.id === id);
    if (!solution) return { error: "الحل ده مش موجود في نوشن." };
    if (picked.length && !clientHref(solution)) return { error: "الحل ده ماينفعش يتشارك: لازم يكون Active على البورتال وليه صفحة أو لينك للعميل." };
    const real = new Set(clients.map((c) => bare(c.id)));
    if (!picked.every((c) => real.has(c))) return { error: "فيه عميل مش موجود في القايمة. حدّث الصفحة." };
    await setShares(id, picked, me.email);
  } catch (err) {
    console.error("[solutions] share:", err instanceof Error ? err.message : err);
    return { error: "حصل خطأ ومتحفظش. جرّب تاني." };
  }
  revalidateTag(SHARES_TAG);
  revalidatePath("/team/solutions", "layout");
  revalidatePath("/portal", "layout");
  return { ok: true, message: picked.length ? `مشترك مع ${picked.length === 1 ? "عميل واحد" : `${picked.length} عملاء`}.` : "بقى للفريق بس." };
}
