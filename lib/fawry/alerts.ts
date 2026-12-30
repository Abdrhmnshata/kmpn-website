import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { fawryAccounts, isLow, loadBalance, type FawryAccount } from "./data";
import type { NewCode } from "./codes";

/**
 * What a client is told on their own Slack: a Fawry code was added and is to be
 * paid, and the money in their ad account is under what KMPN's team set as safe. Each account has its own
 * incoming webhook, SLACK_FAWRY_WEBHOOK_<SLUG>, so one client's codes never
 * reach another's channel; an account without one is told nothing.
 */

/** While it stays low, said again after this long. */
const AGAIN_MS = 24 * 3600_000;

const PAGE = "https://kmpn.agency/portal/tools/fawry";

const webhook = (account: FawryAccount) => {
  const url = process.env[`SLACK_FAWRY_WEBHOOK_${account.slug.toUpperCase().replace(/-/g, "_")}`]?.trim() ?? "";
  return url.startsWith("https://hooks.slack.com/") ? url : null;
};
/** Slack reads these three as markup. */
const plain = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const nf = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });

async function send(account: FawryAccount, text: string): Promise<boolean> {
  const url = webhook(account);
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, unfurl_links: false }),
      signal: AbortSignal.timeout(8000),
    });
    // Its address is a secret: only the answer is logged.
    if (!res.ok) console.error("[fawry] slack:", res.status, (await res.text()).slice(0, 80));
    return res.ok;
  } catch (err) {
    console.error("[fawry] slack:", err instanceof Error ? err.name : "failed");
    return false;
  }
}

/** Told once the code is saved; a Slack that is down never fails the code. */
export async function tellNewCode(account: FawryAccount, c: NewCode): Promise<void> {
  await send(
    account,
    [
      `*كود فوري جديد · ${plain(account.name)}*`,
      `الكود: \`${plain(c.code)}\``,
      `المبلغ: *${nf(c.amount)} ج.م* · ${plain(c.platform)} · الدفع قبل ${c.day}`,
      `ادفعه عن طريق فوري، ثم <${PAGE}|افتح البورتال> واضغط «تم الدفع».`,
    ].join("\n"),
  );
}

/** Takes the turn to warn, so two runs at once say it once. False when it was said lately, or cannot be kept. */
async function claim(account: FawryAccount, now: Date): Promise<boolean> {
  const db = adminClient();
  if (!db) return false;
  const { data, error } = await db
    .from("fw_accounts")
    .update({ low_told_at: now.toISOString() })
    .eq("id", account.id)
    .or(`low_told_at.is.null,low_told_at.lt.${new Date(now.getTime() - AGAIN_MS).toISOString()}`)
    .select("id");
  if (error) console.error(`[fawry:${account.slug}] low balance:`, error.message);
  return !error && data.length > 0;
}

async function forget(account: FawryAccount) {
  const { error } = (await adminClient()?.from("fw_accounts").update({ low_told_at: null }).eq("id", account.id).not("low_told_at", "is", null)) ?? {};
  if (error) console.error(`[fawry:${account.slug}] low balance:`, error.message);
}

/** Run every hour, with the read from Meta (/api/cron/creative-sync). */
export async function warnLowBalances(now = new Date()): Promise<void> {
  await Promise.all(
    ((await fawryAccounts()) ?? []).filter(webhook).map(async (account) => {
      if (account.safe === null) return forget(account);
      const money = await loadBalance(account);
      if (typeof money === "string") return; // not known: neither low nor fine
      if (!isLow(account, money)) return forget(account);
      if (!(await claim(account, now))) return;
      const left = money.hours === null ? "" : ` · يكفي نحو ${nf(money.hours)} ساعة بمعدل الإنفاق الحالي`;
      const sent = await send(
        account,
        [
          `:warning: *رصيد إعلانات ${plain(account.name)} أقل من ${nf(account.safe)} ج.م*`,
          `${money.due ? "المتبقي على ميتا بعد خصم المستحق" : "الرصيد الحالي على ميتا"}: *${money.counted ? "نحو " : ""}${nf(money.left)} ج.م*${left}`,
          `إن كان لديك كود لم يُدفع بعد، ستجده في <${PAGE}|البورتال>.`,
        ].join("\n"),
      );
      // Not said: the next hour tries again.
      if (!sent) await forget(account);
    }),
  );
}
