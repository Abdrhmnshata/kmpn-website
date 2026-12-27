"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import { adminSnapshot } from "@/lib/admin/data";
import { TABS, clientHref, listSolutions } from "@/lib/solutions/registry";
import { SHARES_TAG, bare, isId, setShares } from "@/lib/solutions/shares";
import { TEAM_TAG, setGrant } from "@/lib/solutions/team";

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

/** Whether one account, on the team or a client's, has a solution. The director only. */
export async function giveSolution(solution: string, member: string, on: boolean): Promise<boolean> {
  const me = await requireAdmin({ strict: true });
  if (!TABS.some((t) => t.id === solution) || typeof on !== "boolean") return false;
  try {
    // Taking back always works; giving is only to someone on the team or linked to a client now.
    if (on) {
      const { signups, clientsOf } = await adminSnapshot({ tickets: false });
      const account = signups?.find((s) => s.id === member);
      if (!account?.verified || !(account.team || clientsOf(account.email).length)) return false;
    }
    await setGrant(solution, String(member), on, me.email);
  } catch (err) {
    console.error("[solutions] give:", err instanceof Error ? err.message : err);
    return false;
  }
  revalidateTag(TEAM_TAG);
  revalidatePath("/team/solutions", "layout");
  revalidatePath("/portal", "layout");
  revalidatePath("/admin/signups");
  return true;
}
