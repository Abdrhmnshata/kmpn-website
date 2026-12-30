import "server-only";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { MetaError, accountMoney, dailySpend, movementsSince, type Movement } from "@/lib/creative/meta";
import { adminClient } from "@/lib/supabase/admin";
import { UNDO_MINUTES, countBalance, inMonth, monthsOf, waitingOf, type AddResult, type ByDay, type Code, type CodeState, type NewCode, type SafeResult, type WriteResult } from "./codes";

/**
 * Fawry codes between KMPN and a client: the team adds a code, the client pays
 * it and marks it paid, and both see the same list (fw_codes,
 * 0008_fawry_codes.sql). Nothing here checks who is asking; the pages and
 * actions do.
 */

export type FawryAccount = {
  id: string;
  slug: string;
  name: string;
  metaId: string;
  customerId: string | null;
  /** Under this balance on Meta the client is warned; null when the team set no limit. */
  safe: number | null;
  /** The balance the team read on Meta, to count from while Meta does not tell it; null when they wrote none. */
  counted: { balance: number; at: string } | null;
};
export type Who = { email: string; name: string };

type AccountRow = { id: string; slug: string; name: string; meta_id: string; customer_id: string | null; safe_balance?: number | null; counted_balance?: number | null; counted_at?: string | null };
type CodeRow = {
  id: number;
  code: string;
  amount: number;
  day: string;
  platform: string;
  status: CodeState;
  paid_by: string;
  paid_name: string;
  paid_at: string | null;
  created_at?: string;
};

/* ------------------------------------------------- without the database ---- */

/** What `next dev` uses without the keys: .data/fawry.json, git-ignored. */
type Local = { account: AccountRow; codes: CodeRow[]; /** Null as when the main payment method is a card. */ balance: number | null; due?: number; moved?: Movement[]; spend: Record<string, number> };
const FILE = () => path.join(process.cwd(), ".data", "fawry.json");
async function local(): Promise<Local | null> {
  if (process.env.NODE_ENV === "production" || adminClient()) return null;
  const text = await readFile(FILE(), "utf8").catch(() => null);
  return text ? (JSON.parse(text) as Local) : null;
}
const keep = (copy: Local) => writeFile(FILE(), JSON.stringify(copy, null, 1));

/* -------------------------------------------------------------- read ---- */

const readAccount = (r: AccountRow): FawryAccount => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  metaId: r.meta_id,
  customerId: r.customer_id,
  safe: r.safe_balance == null ? null : Number(r.safe_balance),
  counted: r.counted_balance == null || !r.counted_at ? null : { balance: Number(r.counted_balance), at: r.counted_at },
});
const missing = (code?: string) => code === "PGRST205" || code === "42P01";

/** Null when the tables or the key are not there yet. Every column is read, so the site works before 0010_safe_balance.sql and 0012_counted_balance.sql too. */
export async function fawryAccounts(): Promise<FawryAccount[] | null> {
  const db = adminClient();
  if (!db) {
    const copy = await local();
    return copy ? [readAccount(copy.account)] : null;
  }
  const { data, error } = await db.from("fw_accounts").select("*").order("name");
  if (error) {
    if (missing(error.code)) return null;
    throw new Error(error.message);
  }
  return (data as AccountRow[]).map(readAccount);
}

const COLUMNS = "id, code, amount, day, platform, status, paid_by, paid_name, paid_at, created_at";
const PAGE = 1000;

async function codeRows(account: FawryAccount): Promise<CodeRow[]> {
  const db = adminClient();
  if (!db) return (await local())?.codes ?? [];
  const rows: CodeRow[] = [];
  for (;;) {
    const { data, error } = await db
      .from("fw_codes")
      .select(COLUMNS)
      .eq("account_id", account.id)
      .order("id")
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    rows.push(...(data as CodeRow[]));
    if (data.length < PAGE) return rows;
  }
}

const readCode = (r: CodeRow): Code => ({
  id: r.id,
  code: r.code,
  amount: Number(r.amount),
  day: r.day,
  platform: r.platform,
  status: r.status,
  paidName: r.paid_name,
  paidAt: r.paid_at,
  added: r.created_at ?? "",
});

/** The codes still to be paid, the most urgent first. */
export async function waitingCodes(account: FawryAccount): Promise<Code[]> {
  const db = adminClient();
  if (!db) return waitingOf((await codeRows(account)).map(readCode));
  const { data, error } = await db.from("fw_codes").select(COLUMNS).eq("account_id", account.id).eq("status", "Pending").limit(100);
  if (error) throw new Error(error.message);
  return waitingOf((data as CodeRow[]).map(readCode));
}

export type Codes = {
  waiting: Code[];
  /** What this person marked paid in the last minutes, and may still take back. */
  mine: Code[];
  month: string;
  months: string[];
  /** The month's, whatever their state. */
  codes: Code[];
  today: string;
  /** When they were read. */
  at: string;
  problem: "setup" | "failed" | null;
};

const cairoDay = (at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(at);
const undoFrom = () => new Date(Date.now() - UNDO_MINUTES * 60_000).toISOString();

/** `who` is the signed-in client; without one nothing is theirs to take back. */
export async function loadCodes(account: FawryAccount, wanted?: string, who?: string): Promise<Codes> {
  let problem: Codes["problem"] = null;
  const rows = await codeRows(account).catch((err: { code?: string; message?: string }) => {
    console.error(`[fawry:${account.slug}] codes:`, err.message);
    problem = missing(err.code) ? "setup" : "failed";
    return [] as CodeRow[];
  });
  const now = new Date();
  const today = cairoDay(now);
  const all = rows.map(readCode);
  const months = monthsOf(all, today);
  const month = wanted && months.includes(wanted) ? wanted : today.slice(0, 7);
  const since = Date.parse(undoFrom());
  return {
    waiting: waitingOf(all),
    mine: who ? rows.filter((r) => r.status === "Paid" && r.paid_by === who && r.paid_at !== null && Date.parse(r.paid_at) >= since).map(readCode) : [],
    month,
    months,
    codes: inMonth(all, month),
    today,
    at: now.toISOString(),
    problem,
  };
}

/** `due` is what the ads spent and Meta will take from the balance, 0 when it is out of it already; `left` is what stays after that. `counted` when it is worked out, not Meta's own figure. */
export type Money = { balance: number; due: number; left: number; counted: boolean };
export type Balance = Money & { todaySpend: number; /** How long it lasts at this pace; null when nothing is being spent. */ hours: number | null };

/** Before this hour today's spend says little: yesterday's pace is used. */
const EARLY_HOUR = 3;

const dayIn = (timezone: string, at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(at);

async function metaMoney(account: FawryAccount) {
  const copy = await local();
  return copy ? { balance: copy.balance, due: copy.due ?? 0, timezone: "Africa/Cairo" } : accountMoney(account.metaId);
}

async function spendOf(account: FawryAccount, from: string, to: string): Promise<ByDay> {
  const copy = await local();
  return copy ? new Map(Object.entries(copy.spend).filter(([d]) => d >= from && d <= to)) : dailySpend(account.metaId, from, to);
}

async function movedSince(account: FawryAccount, at: string): Promise<Movement[]> {
  const copy = await local();
  return copy ? (copy.moved ?? []).filter((m) => m.at > at) : movementsSince(account.metaId, at);
}

/**
 * What is on Meta: its own figure, or else the one the team wrote with what
 * Meta's log says went in and out since. The codes' own state is not used: a
 * code paid but not marked so here is in the log all the same.
 */
async function readMoney(account: FawryAccount): Promise<Money & { timezone: string }> {
  const { balance, due, timezone } = await metaMoney(account);
  if (balance !== null) return { balance, due: 0, left: balance, counted: false, timezone };
  if (!account.counted) throw new MetaError("card", "the main payment method is not the balance, and none was written to count from");
  const now = countBalance(account.counted.balance, await movedSince(account, account.counted.at));
  return { balance: now, due, left: Math.max(0, now - due), counted: true, timezone };
}

const rounded = ({ balance, due, left, counted }: Money): Money => ({ balance: Math.round(balance), due: Math.round(due), left: Math.round(left), counted });

/** The ad account's money on Meta now, or why it is not known. */
export async function loadBalance(account: FawryAccount): Promise<Balance | string> {
  try {
    const now = new Date();
    const money = await readMoney(account);
    const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: money.timezone, hour: "2-digit", minute: "2-digit" }).format(now).split(":").map(Number);
    const hour = (h % 24) + m / 60;
    const today = dayIn(money.timezone, now);
    const before = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
    const spend = await spendOf(account, before, today);
    const spent = spend.get(today) ?? 0;
    const rate = hour >= EARLY_HOUR && spent > 0 ? spent / hour : (spend.get(before) ?? 0) / 24;
    return {
      ...rounded(money),
      todaySpend: Math.round(spent),
      hours: rate > 0 ? Math.round(money.left / rate) : null,
    };
  } catch (err) {
    console.error(`[fawry:${account.slug}] balance:`, err instanceof Error ? err.message : err);
    return err instanceof MetaError ? err.reason : "failed";
  }
}

/** Only what is left on Meta, for the client; "card" when Meta tells of a card instead, and null when it did not answer. */
export async function loadMoney(account: FawryAccount): Promise<Money | "card" | null> {
  try {
    return rounded(await readMoney(account));
  } catch (err) {
    console.error(`[fawry:${account.slug}] balance:`, err instanceof Error ? err.message : err);
    return err instanceof MetaError && err.reason === "card" ? "card" : null;
  }
}

/** By what stays after what is due: the rest is spent already. */
export const isLow = (account: FawryAccount, { left }: Money) => account.safe !== null && left < account.safe;

/* ------------------------------------------------------------- write ---- */

type Entry = { who: string; what: "added" | "paid" | "pending" | "expired" | "deleted" | "safe" | "balance"; code: string; day?: string; value?: string };
async function log(account: FawryAccount, entry: Entry) {
  const { error } = (await adminClient()?.from("fw_log").insert({ account_id: account.id, ...entry })) ?? {};
  if (error) console.error(`[fawry:${account.slug}] log:`, error.message);
}

/** The balance the team counts as safe; null for none. */
export async function setSafe(account: FawryAccount, value: number | null, who: Who): Promise<SafeResult> {
  const db = adminClient();
  if (db) {
    const { data, error } = await db.from("fw_accounts").update({ safe_balance: value }).eq("id", account.id).select("id");
    if (error || !data.length) {
      console.error(`[fawry:${account.slug}] safe balance:`, error?.message ?? "no such account");
      return "failed";
    }
  } else {
    const copy = await local();
    if (!copy) return "failed";
    copy.account.safe_balance = value;
    await keep(copy);
  }
  await log(account, { who: who.email, what: "safe", code: "", value: value === null ? "" : String(value) });
  return "ok";
}

/** The balance the team reads on Meta now, to count from; null to stop. */
export async function setCounted(account: FawryAccount, value: number | null, who: Who): Promise<SafeResult> {
  const row = { counted_balance: value, counted_at: value === null ? null : new Date().toISOString() };
  const db = adminClient();
  if (db) {
    const { data, error } = await db.from("fw_accounts").update(row).eq("id", account.id).select("id");
    if (error || !data.length) {
      console.error(`[fawry:${account.slug}] counted balance:`, error?.message ?? "no such account");
      return "failed";
    }
  } else {
    const copy = await local();
    if (!copy) return "failed";
    Object.assign(copy.account, row);
    await keep(copy);
  }
  await log(account, { who: who.email, what: "balance", code: "", value: value === null ? "" : String(value) });
  return "ok";
}

export async function addCode(account: FawryAccount, c: NewCode, who: Who): Promise<AddResult> {
  const db = adminClient();
  if (db) {
    const { error } = await db.from("fw_codes").insert({ account_id: account.id, ...c, added_by: who.email });
    if (error) {
      if (error.code === "23505") return "taken";
      console.error(`[fawry:${account.slug}] add:`, error.message);
      return "failed";
    }
  } else {
    const copy = await local();
    if (!copy) return "failed";
    if (copy.codes.some((x) => x.code === c.code)) return "taken";
    copy.codes.push({ id: Math.max(0, ...copy.codes.map((x) => x.id)) + 1, ...c, status: "Pending", paid_by: "", paid_name: "", paid_at: null, created_at: new Date().toISOString() });
    await keep(copy);
  }
  await log(account, { who: who.email, what: "added", code: c.code, day: c.day, value: String(c.amount) });
  return "ok";
}

/** What a code can come from to be this. */
const FROM: Record<CodeState, CodeState[]> = { Paid: ["Pending"], Expired: ["Pending"], Pending: ["Paid", "Expired"] };

/**
 * Changes a code's state, only from one it can come from, in one statement: two
 * people pressing at once cannot undo each other. `own` is for a client: they
 * take back only what they marked paid themselves in the last minutes.
 */
export async function setCodeStatus(account: FawryAccount, id: number, to: CodeState, who: Who, own = false): Promise<WriteResult> {
  const patch = {
    status: to,
    paid_by: to === "Paid" ? who.email : "",
    paid_name: to === "Paid" ? who.name : "",
    paid_at: to === "Paid" ? new Date().toISOString() : null,
  };
  const mineOnly = own && to === "Pending";
  let code: string | undefined;
  const db = adminClient();
  if (db) {
    let q = db.from("fw_codes").update(patch).eq("account_id", account.id).eq("id", id).in("status", FROM[to]);
    if (mineOnly) q = q.eq("status", "Paid").eq("paid_by", who.email).gte("paid_at", undoFrom());
    const { data, error } = await q.select("code");
    if (error) {
      console.error(`[fawry:${account.slug}] status:`, error.message);
      return "failed";
    }
    code = data[0]?.code;
    if (code === undefined) {
      const { data: now, error: unread } = await db.from("fw_codes").select("status").eq("account_id", account.id).eq("id", id).maybeSingle();
      if (unread) return "failed";
      return !now ? "gone" : now.status === to ? "ok" : "changed";
    }
  } else {
    const copy = await local();
    const row = copy?.codes.find((c) => c.id === id);
    if (!copy || !row) return "gone";
    if (row.status === to) return "ok";
    if (!FROM[to].includes(row.status) || (mineOnly && (row.paid_by !== who.email || (row.paid_at ?? "") < undoFrom()))) return "changed";
    Object.assign(row, patch);
    await keep(copy);
    code = row.code;
  }
  await log(account, { who: who.email, what: to === "Paid" ? "paid" : to === "Expired" ? "expired" : "pending", code });
  return "ok";
}

/** Only a code nobody paid: a paid one is part of the record. */
export async function deleteCode(account: FawryAccount, id: number, who: Who): Promise<WriteResult> {
  let gone: Pick<CodeRow, "code" | "day" | "amount"> | undefined;
  const db = adminClient();
  if (db) {
    const { data, error } = await db.from("fw_codes").delete().eq("account_id", account.id).eq("id", id).neq("status", "Paid").select("code, day, amount");
    if (error) {
      console.error(`[fawry:${account.slug}] delete:`, error.message);
      return "failed";
    }
    gone = data[0];
    if (!gone) {
      const { data: now, error: unread } = await db.from("fw_codes").select("id").eq("account_id", account.id).eq("id", id).maybeSingle();
      return unread ? "failed" : now ? "changed" : "ok";
    }
  } else {
    const copy = await local();
    gone = copy?.codes.find((c) => c.id === id && c.status !== "Paid");
    if (!copy || !gone) return "changed";
    copy.codes = copy.codes.filter((c) => c.id !== id);
    await keep(copy);
  }
  await log(account, { who: who.email, what: "deleted", code: gone.code, day: gone.day, value: String(gone.amount) });
  return "ok";
}
