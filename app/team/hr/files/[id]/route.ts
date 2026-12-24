import { notFound } from "next/navigation";
import { isAdminEmail } from "@/lib/admin/auth";
import { requireEmployee } from "@/lib/hr/me";
import { fileUrl, listDocuments, listRequests, moreReady } from "@/lib/hr/more";
import { getUser } from "@/lib/supabase/auth";

export const dynamic = "force-dynamic";

/**
 * Opens one file: the person's own, or any of them for the director. The
 * link it leads to works for a minute.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUser();
  const director = Boolean(user?.email_confirmed_at && isAdminEmail(user.email ?? ""));
  const me = director ? null : await requireEmployee();
  if (!(await moreReady())) notFound();
  const ofRequest = new URL(request.url).searchParams.get("of") === "request";
  const found = ofRequest ? (await listRequests()).find((r) => r.id === id) : (await listDocuments()).find((d) => d.id === id);
  if (!found || (me && found.employeeId !== me.person.id)) notFound();
  const path = "data" in found ? String(found.data.path ?? "") : found.path;
  if (!path) notFound();
  return new Response(null, { status: 302, headers: { location: await fileUrl(path), "cache-control": "no-store" } });
}
