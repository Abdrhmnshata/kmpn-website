import { createSign } from "node:crypto";
import { parseServiceAccount } from "@/lib/reports/credentials";

/** Temporary, preview only: says whether the reports' service account can use the Drive API. No file names or contents. */
export const dynamic = "force-dynamic";

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");

export async function GET(req: Request) {
  if (process.env.VERCEL_ENV === "production") return new Response("Not found", { status: 404 });
  const parsed = parseServiceAccount(process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? "");
  if ("error" in parsed) return Response.json({ step: "key", error: parsed.error.split("(")[0] });
  const now = Math.floor(Date.now() / 1000);
  const aud = "https://oauth2.googleapis.com/token";
  const body = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({ iss: parsed.account.client_email, scope: "https://www.googleapis.com/auth/drive.readonly", aud, iat: now, exp: now + 600 }))}`;
  const s = createSign("RSA-SHA256");
  s.update(body);
  const res = await fetch(aud, { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${body}.${b64(s.sign(parsed.account.private_key))}` }) });
  if (!res.ok) return Response.json({ step: "token", status: res.status });
  const { access_token } = (await res.json()) as { access_token: string };
  const headers = { authorization: `Bearer ${access_token}` };
  const ask = async (url: string) => {
    const r = await fetch(url, { headers });
    const j = (await r.json().catch(() => ({}))) as { error?: { message?: string; errors?: { reason?: string }[] }; files?: { mimeType: string }[]; hasThumbnail?: boolean; mimeType?: string };
    return { status: r.status, reason: j.error?.errors?.[0]?.reason, files: j.files?.map((f) => f.mimeType), thumb: j.hasThumbnail, type: j.mimeType };
  };
  const q = new URL(req.url).searchParams;
  const id = q.get("file"), folder = q.get("folder");
  const ok = /^[\w-]{10,80}$/;
  return Response.json({
    project: parsed.account.client_email.split("@")[1],
    file: id && ok.test(id) ? await ask(`https://www.googleapis.com/drive/v3/files/${id}?fields=mimeType,hasThumbnail&supportsAllDrives=true`) : null,
    folder: folder && ok.test(folder) ? await ask(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`'${folder}' in parents and trashed=false`)}&fields=files(mimeType)&supportsAllDrives=true&includeItemsFromAllDrives=true`) : null,
  });
}
