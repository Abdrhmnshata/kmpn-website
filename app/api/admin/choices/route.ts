import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { deliverableKey, resourceKey } from "@/lib/portal/access";
import { deliveriesFor } from "@/lib/portal/client-deliveries";
import { getPortalDataForCustomer, type PortalData } from "@/lib/portal/notion";

/**
 * One client's resources and deliverables by name, for the director to pick
 * which of them an account sees (components/admin/AccessForm.tsx). Read only
 * when such a list is opened, so /admin/signups never reads every client
 * from Notion.
 */

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** Everything «التسليمات» shows this client, less its reports; the content library's pieces under its name. */
function deliverablesOf(id: string, data: PortalData) {
  const rows = data.deliverables.map((d) => ({ key: resourceKey(d.id), name: d.name }));
  const handed = deliveriesFor([id])
    .map((d) => ({ key: deliverableKey(d), name: d.title }))
    .filter((d) => !rows.some((r) => r.key === d.key));
  const pieces = data.library.map((p) => ({ key: resourceKey(p.id), name: p.name, group: "مكتبة المحتوى" }));
  return [...handed, ...rows, ...pieces];
}

export async function GET(request: Request) {
  await requireAdmin();
  const id = new URL(request.url).searchParams.get("client") ?? "";
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return reply(400, {});
  try {
    const data = await getPortalDataForCustomer(id);
    if (!data.linked) return reply(502, {});
    return reply(200, {
      resources: data.resources.map((r) => ({ key: resourceKey(r.id), name: r.name })),
      deliverables: deliverablesOf(id, data),
    });
  } catch (err) {
    console.error("[admin] choices:", err instanceof Error ? err.message : err);
    return reply(502, {});
  }
}
