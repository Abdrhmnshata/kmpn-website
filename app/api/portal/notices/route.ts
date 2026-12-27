import { markSeen, myBell } from "@/lib/portal/notices-data";
import { currentAccountId } from "@/lib/portal/session";

/** The bell of the signed-in client's portal (components/portal/Bell.tsx): what it lists, and what was seen. */
export const dynamic = "force-dynamic";

const signedOut = () => new Response("Not found", { status: 404 });

export async function GET() {
  if (!(await currentAccountId())) return signedOut();
  return Response.json({ notices: await myBell() }, { headers: { "cache-control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (!(await currentAccountId())) return signedOut();
  const raw = await request.text().catch(() => "");
  let ids: unknown = null;
  try {
    ids = raw.length <= 10_000 ? JSON.parse(raw)?.ids : null;
  } catch {
    // Not ours: answered below.
  }
  if (!Array.isArray(ids)) return new Response("Bad request", { status: 400 });
  await markSeen(ids.filter((id): id is string => typeof id === "string").slice(0, 50));
  return new Response(null, { status: 204 });
}
