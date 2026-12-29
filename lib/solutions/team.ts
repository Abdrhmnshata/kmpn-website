import "server-only";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { notFound } from "next/navigation";
import { requireTeam, teamMember } from "@/lib/admin/auth";
import type { Profile } from "@/lib/supabase/auth";
import { adminClient } from "@/lib/supabase/admin";
import { TABS, listSolutions } from "./registry";

/**
 * Which of the portal's solutions each account was given (solution_team,
 * supabase/migrations/0007_solution_team.sql). For someone on the team it is a
 * tab here; for a client's account, a tool in their own portal (./shares.ts).
 * Nobody but the director sees any until the director gives it to them.
 */

export const TEAM_TAG = "solution-team";
export type Grant = { solution: string; member: string };

/** `next dev` without the key: a file, git-ignored. */
const FILE = path.join(process.cwd(), ".data", "solution-team.json");
const isLocal = () => process.env.NODE_ENV !== "production" && !adminClient();

const read = unstable_cache(
  async (): Promise<Grant[]> => {
    const db = adminClient();
    if (!db) return [];
    const { data, error } = await db.from("solution_team").select("solution_id, member_id").limit(1000);
    // Without the table nobody was given anything yet.
    if (error && error.code !== "PGRST205" && error.code !== "42P01") throw new Error(error.message);
    return (data ?? []).map((r) => ({ solution: r.solution_id as string, member: r.member_id as string }));
  },
  ["solution-team-v1"],
  { revalidate: 60, tags: [TEAM_TAG] },
);

export async function listGrants(): Promise<Grant[]> {
  if (isLocal()) return JSON.parse(await readFile(FILE, "utf8").catch(() => "[]")) as Grant[];
  return read();
}

/** Gives one person a solution, or takes it back. The caller has checked it is the director. */
export async function setGrant(solution: string, member: string, on: boolean, by: string): Promise<void> {
  if (isLocal()) {
    const rest = (await listGrants()).filter((g) => g.solution !== solution || g.member !== member);
    await writeFile(FILE, JSON.stringify(on ? [...rest, { solution, member }] : rest));
    return;
  }
  const db = adminClient();
  if (!db) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  const { error } = on
    ? await db
        .from("solution_team")
        .upsert({ solution_id: solution, member_id: member, given_by: by }, { onConflict: "solution_id,member_id", ignoreDuplicates: true })
    : await db.from("solution_team").delete().eq("solution_id", solution).eq("member_id", member);
  if (error) throw new Error(error.message);
}

export type Tab = { id: string; path: string; label: string; /** Its "Portal" tag in Notion is not Active: only the director sees it. */ off: boolean };

/**
 * One team member's tabs: the solutions they were given that are Active
 * in Notion. The director has them all. When Notion does not answer, what was
 * given still shows: the tag is for managing the list, not a lock.
 */
export async function tabsOf(me: { id: string; admin: boolean }): Promise<Tab[]> {
  const [{ solutions, problem }, grants] = await Promise.all([listSolutions(), me.admin ? [] : listGrants()]);
  return TABS.flatMap((t) => {
    const off = !problem && !solutions.find((s) => s.id === t.id)?.onPortal;
    const mine = me.admin || (!off && grants.some((g) => g.solution === t.id && g.member === me.id));
    return mine ? [{ ...t, off }] : [];
  });
}

/** The signed-in person's tabs. */
export const myTabs = cache(async (): Promise<Tab[]> => {
  const me = await teamMember();
  return me ? tabsOf(me) : [];
});

export const maySee = async (solution: string) => (await myTabs()).some((t) => t.id === solution);

/** For a solution's pages and actions: a redirect to /login when signed out, a plain 404 for who was not given it. */
export async function requireSolution(solution: string, next: string): Promise<{ profile: Profile; admin: boolean }> {
  const profile = await requireTeam(next);
  const me = await teamMember();
  if (!me || !(await maySee(solution))) notFound();
  return { profile, admin: me.admin };
}
