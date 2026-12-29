"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireClients } from "@/lib/admin/auth";
import { canReceiveResource } from "@/lib/portal/format";
import { getPortalDataForCustomer, markResourceReceived } from "@/lib/portal/notion";

export type TeamState = { ok?: boolean; error?: string; message?: string };

/**
 * «تم الاستلام» on a resource the client sent: the row moves to "Client
 * delivered" in Notion. The account managers and the director only; the row must be
 * one of this client's and waiting for that.
 */
export async function receiveResource(_: TeamState, form: FormData): Promise<TeamState> {
  const customer = String(form.get("customer") ?? "").trim().slice(0, 64);
  const resource = String(form.get("resource") ?? "").trim().slice(0, 64);
  await requireClients(`/team/${customer}`);
  if (!customer || !resource) return { error: "الطلب مش واضح. حدّث الصفحة." };
  try {
    const data = await getPortalDataForCustomer(customer);
    const row = data.resources.find((r) => r.id === resource);
    if (!row) return { error: "الطلب ده مش موجود عند العميل ده." };
    if (!canReceiveResource(row.status)) return { ok: true, message: "اتأكد استلامه بالفعل." };
    if (!(await markResourceReceived(resource))) {
      return { error: "قاعدة الموارد دي مفيهاش حالة Client delivered في نوشن." };
    }
  } catch (err) {
    const status = (err as { status?: number } | null)?.status;
    console.error("[team] receive:", err instanceof Error ? err.message : err);
    return {
      error:
        status === 403
          ? "نوشن رفض التعديل: فعّل «Update content» لـ KMPN Portal."
          : "حصل خطأ ومتحفظش. جرّب تاني.",
    };
  }
  // The client's portal and every view of it show the new status at once.
  revalidateTag("portal-data");
  revalidatePath("/portal", "layout");
  revalidatePath("/team", "layout");
  revalidatePath("/admin", "layout");
  return { ok: true, message: "اتأكد الاستلام." };
}
