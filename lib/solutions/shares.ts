import "server-only";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { currentClient, portalData } from "@/lib/portal/session";
import { adminClient } from "@/lib/supabase/admin";
import { clientHref, listSolutions, type Solution } from "./registry";

/**
 * Which solutions which clients may open (solution_shares,
 * supabase/migrations/0006_shared_solutions.sql). Nothing is shared until the
 * director picks a client for it.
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
 * The clients the signed-in account sees all of. An account given only some
 * of its client's portal (lib/portal/access.ts) was not given these.
 */
const myCustomers = cache(async (): Promise<string[]> => {
  const client = await currentClient();
  if (!client.verified) return [];
  return (await portalData()).customers.filter((c) => c.access === null).map((c) => bare(c.id));
});

/** The solutions shared with the signed-in client. Anything unread counts as not shared. */
export const myTools = cache(async (): Promise<ClientTool[]> => {
  // Out of the try: signed out, this redirects by throwing, which must not end as "nothing shared".
  await currentClient();
  try {
    const [mine, shares] = await Promise.all([myCustomers(), listShares()]);
    const shared = new Set(shares.filter((s) => mine.includes(s.customer)).map((s) => s.solution));
    if (!shared.size) return [];
    return (await listSolutions()).solutions.flatMap((solution) => {
      const href = shared.has(solution.id) ? clientHref(solution) : null;
      return href ? [{ solution, href }] : [];
    });
  } catch (err) {
    console.error("[solutions] shared with a client:", err instanceof Error ? err.message : err);
    return [];
  }
});

/**
 * Whether the signed-in client may see this solution's data for one client:
 * it is shared with exactly that client, and the account is theirs. Belonging
 * to one client that has it does not open another's.
 */
export async function mayOpen(solution: string, customerId: string | null): Promise<boolean> {
  if (!customerId) return false;
  const [mine, shares, tools] = await Promise.all([myCustomers(), listShares(), myTools()]);
  const id = bare(customerId);
  return (
    mine.includes(id) &&
    tools.some((t) => t.solution.id === solution) &&
    shares.some((s) => s.solution === solution && s.customer === id)
  );
}
