import { isKmpnAccount } from "@/lib/admin/auth";
import { readDevice, type DeviceHints } from "@/lib/portal/device";
import { PORTAL_NAV, onPath } from "@/lib/portal/nav";
import { TEAM_FLAG } from "@/lib/supabase/admin";
import { getAuthClient } from "@/lib/supabase/auth";
import { sessionClaims } from "@/lib/supabase/claims";
import { logVisit } from "@/lib/supabase/visits";

/**
 * The portal tells us a client opened one of its pages (VisitPing). Who it is
 * comes from the session, the place from Vercel's own headers, and the page
 * must be a portal page: the browser only adds which device it is. KMPN's
 * team and the director are never logged. Always answers 204, so a log that
 * is down or not set up changes nothing for the client.
 */

export const dynamic = "force-dynamic";

const done = () => new Response(null, { status: 204 });

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Vercel writes a city's non-ASCII letters percent-encoded. */
function decoded(value: string | null) {
  if (!value) return null;
  try {
    return decodeURIComponent(value).slice(0, 80) || null;
  } catch {
    return null;
  }
}

/** The menu key of a portal path ("/portal/meetings/<id>" is "meetings"); null when it is not one. */
const pageOf = (path: string) =>
  PORTAL_NAV.find((p) => (p.href === "/portal" ? path === "/portal" : onPath(path, p.href)))?.key ?? null;

export async function POST(request: Request) {
  const supabase = await getAuthClient();
  const user = supabase ? await sessionClaims(supabase) : null;
  if (!user || isKmpnAccount(user.email, user.app[TEAM_FLAG] === true)) return done();

  const raw = await request.text().catch(() => "");
  if (raw.length > 1000) return done();
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) ?? {};
  } catch {
    return done();
  }
  const page = pageOf(text(body.path, 200));
  if (!page) return done();

  const hints: DeviceHints = {
    model: text(body.model, 60),
    platformVersion: text(body.platformVersion, 20),
    touch: body.touch === true,
  };
  const device = readDevice((request.headers.get("user-agent") ?? "").slice(0, 600), hints);
  await logVisit({
    userId: user.id,
    page,
    ...device,
    country: text(request.headers.get("x-vercel-ip-country"), 2) || null,
    city: decoded(request.headers.get("x-vercel-ip-city")),
  });
  return done();
}
