import { NextResponse } from "next/server";
import { getUser, profileOf } from "@/lib/supabase/auth";
import { commentTarget, getEditThreads, getPortalData } from "@/lib/portal/notion";
import { isCommentKind } from "@/lib/portal/format";

/**
 * The comments on one of the signed-in client's rows, read when they open
 * «التعليقات» on it: a list can hold dozens of rows, and Notion gives the
 * comments of one page per request.
 */

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return reply(401, { error: "انتهت جلستك. سجّل الدخول من جديد." });
  const profile = profileOf(user);
  if (!profile.verified) return reply(403, { error: "أكّد بريدك الإلكتروني أولًا." });

  const params = new URL(request.url).searchParams;
  const kind = params.get("kind") ?? "";
  const target = isCommentKind(kind)
    ? commentTarget(await getPortalData(profile.email), kind, params.get("id") ?? "")
    : null;
  if (!target) return reply(403, { error: "هذا العنصر غير متاح لحسابك." });

  const threads = (await getEditThreads([target.id]))[target.id];
  return threads ? reply(200, { threads }) : reply(502, { error: "تعذّر تحميل التعليقات الآن." });
}
