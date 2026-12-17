import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { resourceKey } from "@/lib/portal/access";
import { getPortalDataForCustomer } from "@/lib/portal/notion";

/**
 * One client's resources by name, for the director to pick which of them an
 * account sees (components/admin/AccessForm.tsx). Read only when that list is
 * opened, so /admin/signups never reads every client from Notion.
 */

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: Request) {
  await requireAdmin();
  const id = new URL(request.url).searchParams.get("client") ?? "";
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return reply(400, {});
  try {
    const { linked, resources } = await getPortalDataForCustomer(id);
    if (!linked) return reply(502, {});
    return reply(200, { resources: resources.map((r) => ({ key: resourceKey(r.id), name: r.name })) });
  } catch (err) {
    console.error("[admin] resources:", err instanceof Error ? err.message : err);
    return reply(502, {});
  }
}
