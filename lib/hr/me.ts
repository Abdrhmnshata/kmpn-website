import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { getUser, profileOf } from "@/lib/supabase/auth";
import { isAdminEmail } from "@/lib/admin/auth";
import { isCurrent } from "./data";
import { HrError, listPeople, type Actor } from "./store";
import type { Person } from "./types";

export const HR_HOME = "/team/hr";

/** The signed-in account as the auth server has it now, once per request. */
const freshUser = cache(getUser);

export type Me = {
  person: Person;
  actor: Actor;
  /** Working people whose requests come to me. */
  reports: Person[];
  /** Everyone working now. */
  people: Person[];
};

/**
 * For the team's HR pages and actions (/team/hr): the person whose address in
 * hr_employees is this confirmed account's. Someone who left is out at once.
 * Everyone else gets a plain 404; the director without a row of their own
 * goes to /admin/hr.
 */
export const requireEmployee = cache(async (): Promise<Me> => {
  const user = await freshUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(HR_HOME)}`);
  if (!user.email_confirmed_at || !user.email) notFound();
  const email = user.email.toLowerCase();
  // Before the tables exist there is no one to find: same 404 as a stranger.
  const people = (
    await listPeople().catch((err) => {
      if (err instanceof HrError && err.reason === "setup") return [];
      throw err;
    })
  ).filter(isCurrent);
  const person = people.find((p) => p.email === email);
  if (!person) {
    if (isAdminEmail(email)) redirect("/admin/hr");
    notFound();
  }
  return {
    person,
    actor: { email, name: person.name || profileOf(user).name },
    reports: people.filter((p) => p.managerId === person.id),
    people,
  };
});

/** For the manager's pages: 404 for anyone nobody reports to. */
export async function requireManager(): Promise<Me> {
  const me = await requireEmployee();
  if (!me.reports.length) notFound();
  return me;
}

/**
 * Who may see and change pay: the director, and a working employee the
 * director marked as the accountant. 404 for everyone else.
 */
export async function requirePayroll(): Promise<Actor> {
  const user = await freshUser();
  if (user?.email_confirmed_at && isAdminEmail(user.email ?? "")) {
    return { email: user.email!.toLowerCase(), name: profileOf(user).name };
  }
  const me = await requireEmployee();
  if (!me.person.accountant) notFound();
  return me.actor;
}

/** Where a sign-in with no page asked for lands: the team's people go to their own HR page. */
export async function homeOf(email: string | undefined): Promise<string> {
  if (!email || isAdminEmail(email)) return "/portal";
  try {
    const mine = (await listPeople()).find((p) => p.email === email.toLowerCase());
    return mine && isCurrent(mine) ? HR_HOME : "/portal";
  } catch {
    return "/portal";
  }
}
