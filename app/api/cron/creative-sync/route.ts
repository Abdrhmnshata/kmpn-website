import { timingSafeEqual } from "node:crypto";
import { syncAll } from "@/lib/creative/sync";
import { StoreError } from "@/lib/creative/store";
import { warnLowBalances } from "@/lib/fawry/alerts";
import { syncPartnerCards, syncReferralStages } from "@/lib/partners/notion";

/**
 * The hourly read from Meta (vercel.json: one entry per hour, because the
 * Hobby plan runs an entry once a day, some time within its hour). Vercel sends CRON_SECRET with its
 * own calls; without it set, nothing gets in. Each run takes the accounts
 * that waited longest, so what one run has no time for, the next one does.
 * It also warns a client on their Slack that their ad account is running out, and
 * brings the partners' referrals up to date with Pipedrive, where each partner has a card.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function allowed(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const want = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!allowed(req)) return new Response("Not found", { status: 404 });
  const warned = warnLowBalances().catch((err) => console.error("[fawry] low balance:", err instanceof Error ? err.message : err));
  const followed = syncReferralStages().catch((err) => console.error("[partners] sync:", err instanceof Error ? err.message : err));
  const cards = syncPartnerCards().catch((err) => console.error("[partners] cards:", err instanceof Error ? err.message : err));
  try {
    return Response.json(await syncAll(Date.now() + 48_000));
  } catch (err) {
    console.error("[creative] cron:", err instanceof Error ? err.message : err);
    return Response.json({ error: err instanceof StoreError ? err.reason : "failed" }, { status: 500 });
  } finally {
    await Promise.all([warned, followed, cards]);
  }
}
