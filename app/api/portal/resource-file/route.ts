import { NextResponse } from "next/server";
import { getUser, profileOf } from "@/lib/supabase/auth";
import { getPortalData, uploadFileToNotion } from "@/lib/portal/notion";
import { RESOURCE_FILE_MAX, canSendResource } from "@/lib/portal/format";

/**
 * One file a client sends from «الموارد المطلوبة»: checked, then put in
 * Notion's storage. The browser sends one file per request (Vercel takes at
 * most 4.5 MB in one) and then hands the upload ids to the sendResourceFiles
 * action, which attaches them to the Notion row.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TOO_BIG = "الملف أكبر من 4 ميجابايت. ضع رابطه (Google Drive أو WeTransfer) في خانة الرابط.";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return fail(401, "انتهت جلستك. سجّل الدخول من جديد.");
  const profile = profileOf(user);
  if (!profile.verified) return fail(403, "أكّد بريدك الإلكتروني أولًا.");

  // The form's own fields add a little to the file.
  if (Number(request.headers.get("content-length") ?? 0) > RESOURCE_FILE_MAX + 64 * 1024) {
    return fail(413, TOO_BIG);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, "تعذّرت قراءة الملف. حاول مرة أخرى.");
  }
  const resourceId = typeof form.get("resource") === "string" ? (form.get("resource") as string) : "";
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return fail(400, "الملف فارغ.");
  if (file.size > RESOURCE_FILE_MAX) return fail(413, TOO_BIG);
  // Notion tells a file's type from its extension (see uploadFileToNotion).
  if (!/\.[\p{L}\p{N}]{1,10}$/u.test(file.name)) {
    return fail(400, "اسم الملف بلا امتداد (مثل ‎.pdf‎ أو ‎.png‎). أعد تسميته أو اضغطه في ملف zip.");
  }

  // Only one of this client's own rows that still takes files.
  const data = await getPortalData(profile.email);
  const row = data.resources.find((r) => r.id === resourceId);
  if (!row || !canSendResource(row.status)) return fail(403, "هذا الطلب غير متاح لحسابك.");

  try {
    return NextResponse.json(await uploadFileToNotion(file));
  } catch (err) {
    console.error("[portal] resource file upload:", err instanceof Error ? err.message : err);
    if ((err as { status?: number }).status === 400) {
      return fail(400, "نوع هذا الملف غير مقبول. اضغطه في ملف zip أو ضع رابطه.");
    }
    return fail(502, "تعذّر رفع الملف الآن. حاول مرة أخرى بعد قليل.");
  }
}
