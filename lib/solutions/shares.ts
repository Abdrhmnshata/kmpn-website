import "server-only";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { currentAccountId, currentClient, portalData } from "@/lib/portal/session";
import { adminClient } from "@/lib/supabase/admin";
import type { PortalData } from "@/lib/portal/notion";
import { CLIENT_LABEL, clientHref, listSolutions, type Solution } from "./registry";
import { listGrants } from "./team";

/**
 * Which solutions which clients may open: a solution shared with the whole
 * client (solution_shares, supabase/migrations/0006_shared_solutions.sql), or
 * given to one account of theirs (./team.ts), both by the director. Nothing
 * is open until then.
 */

export const bare = (id: string) => id.replace(/-/g, "").toLowerCase();
export const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{32}$/.test(v);
export const SHARES_TAG = "solution-shares";

type Share = { solution: string; customer: string };

/** `next dev` without the key: a file, git-ignored. */
const FILE = path.join(process.cwd(), ".data", "solution-shares.json");
const isLocal = () => process.env.NODE_ENV !== "production" && !adminClient();

const read = unstable_cache(
  async (): Promise<Share[]> => {
    const db = adminClient();
    if (!db) return [];
    const { data, error } = await db.from("solution_shares").select("solution_id, customer_id").limit(1000);
    // Without the table nothing is shared yet.
    if (error && error.code !== "PGRST205" && error.code !== "42P01") throw new Error(error.message);
    return (data ?? []).map((r) => ({ solution: r.solution_id as string, customer: r.customer_id as string }));
  },
  ["solution-shares-v1"],
  { revalidate: 60, tags: [SHARES_TAG] },
);

export async function listShares(): Promise<Share[]> {
  if (isLocal()) return JSON.parse(await readFile(FILE, "utf8").catch(() => "[]")) as Share[];
  return read();
}

/** Replaces the clients of one solution. The caller has checked it is the director. */
export async function setShares(solution: string, customers: string[], by: string): Promise<void> {
  if (isLocal()) {
    const rest = (await listShares()).filter((s) => s.solution !== solution);
    await writeFile(FILE, JSON.stringify([...rest, ...customers.map((customer) => ({ solution, customer }))]));
    return;
  }
  const db = adminClient();
  if (!db) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  // Taken away first: if the second step fails, too few see it, never too many.
  let gone = db.from("solution_shares").delete().eq("solution_id", solution);
  if (customers.length) gone = gone.not("customer_id", "in", `(${customers.join(",")})`);
  const removed = await gone;
  if (removed.error) throw new Error(removed.error.message);
  if (!customers.length) return;
  const added = await db
    .from("solution_shares")
    .upsert(
      customers.map((customer) => ({ solution_id: solution, customer_id: customer, shared_by: by })),
      { onConflict: "solution_id,customer_id", ignoreDuplicates: true },
    );
  if (added.error) throw new Error(added.error.message);
}

/* ------------------------------------------------ the signed-in client ---- */

export type ClientTool = { solution: Solution; href: string };

/**
 * Who may see what, for one signed-in account. Of the clients it is linked to:
 * one it sees all of has what is shared with that client; an account given
 * only part of the portal (lib/portal/access.ts) has only what was given to
 * the account itself.
 */
type Mine = {
  customers: { id: string; whole: boolean }[];
  /** Solutions given to this account. */
  given: Set<string>;
  shares: Share[];
};

/** One account's; `id` is null for the client as a whole, who has what is shared with it. */
async function mineOf(customers: PortalData["customers"], id: string | null): Promise<Mine> {
  const [shares, grants] = await Promise.all([listShares(), listGrants()]);
  return {
    customers: customers.map((c) => ({ id: bare(c.id), whole: c.access === null })),
    given: new Set(grants.filter((g) => g.member === id).map((g) => g.solution)),
    shares,
  };
}

const readMine = cache(async (): Promise<Mine> => {
  const client = await currentClient();
  if (!client.verified) return { customers: [], given: new Set(), shares: [] };
  const [data, id] = await Promise.all([portalData(), currentAccountId()]);
  return mineOf(data.customers, id);
});

const sees = ({ given, shares }: Mine, solution: string, customer: { id: string; whole: boolean }) =>
  given.has(solution) || (customer.whole && shares.some((s) => s.solution === solution && s.customer === customer.id));

async function toolsIn(mine: Mine): Promise<ClientTool[]> {
  if (!mine.customers.length || (!mine.given.size && !mine.shares.length)) return [];
  return (await listSolutions()).solutions.flatMap((solution) => {
    const href = mine.customers.some((c) => sees(mine, solution.id, c)) ? clientHref(solution) : null;
    return href ? [{ solution, href }] : [];
  });
}

const none = (err: unknown): ClientTool[] => {
  console.error("[solutions] shared with a client:", err instanceof Error ? err.message : err);
  return [];
};

/** The same for the director looking at a client's portal as one of its accounts. */
export const toolsAs = (customers: PortalData["customers"], accountId: string) =>
  mineOf(customers, accountId).then(toolsIn).catch(none);

/** And which of its clients it has this solution for (mayOpen, for someone else's account). */
export async function customersWith(solution: string, customers: PortalData["customers"], accountId: string): Promise<string[]> {
  const mine = await mineOf(customers, accountId);
  return mine.customers.filter((c) => sees(mine, solution, c)).map((c) => c.id);
}

/**
 * For the director looking at a client as a whole: what is shared with all of
 * it, and what only some of its people were given, with their names.
 */
export async function toolsOfClient(
  customers: PortalData["customers"],
  people: { id: string; name: string }[],
): Promise<{ tools: ClientTool[]; some: { label: string; names: string[] }[] }> {
  try {
    const [mine, grants] = await Promise.all([mineOf(customers, null), listGrants()]);
    const names = (solution: string) =>
      people.filter((p) => grants.some((g) => g.solution === solution && g.member === p.id)).map((p) => p.name);
    const given = new Set(grants.map((g) => g.solution).filter((s) => names(s).length));
    const [whole, tools] = await Promise.all([toolsIn(mine), toolsIn({ ...mine, given })]);
    const some = tools
      .filter((t) => !whole.some((w) => w.solution.id === t.solution.id))
      .map((t) => ({ label: CLIENT_LABEL[t.solution.id] ?? t.solution.name, names: names(t.solution.id) }));
    return { tools, some };
  } catch (err) {
    return { tools: none(err), some: [] };
  }
}

/** The menu's link: the solution itself when there is one, a page listing them when there are more. */
export function toolsLink(tools: ClientTool[]): { label: string; href: string } | null {
  if (!tools.length) return null;
  const [{ solution, href }] = tools;
  const label = CLIENT_LABEL[solution.id];
  return tools.length === 1 && label ? { label, href } : { label: "أدواتك", href: "/portal/tools" };
}

/** The solutions the signed-in client may open. Anything unread counts as not shared. */
export const myTools = cache(async (): Promise<ClientTool[]> => {
  // Out of the try: signed out, this redirects by throwing, which must not end as "nothing shared".
  await currentClient();
  return readMine().then(toolsIn).catch(none);
});

/**
 * Whether the signed-in client may see this solution's data for one client:
 * the account is linked to exactly that client and has the solution for it.
 * Belonging to one client that has it does not open another's.
 */
export async function mayOpen(solution: string, customerId: string | null): Promise<boolean> {
  if (!customerId || !(await myTools()).some((t) => t.solution.id === solution)) return false;
  const mine = await readMine();
  const customer = mine.customers.find((c) => c.id === bare(customerId));
  return Boolean(customer && sees(mine, solution, customer));
}
