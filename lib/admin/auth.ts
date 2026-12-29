import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { getProfile, getUser, profileOf, type Profile } from "@/lib/supabase/auth";
import { TEAM_FLAG, marksOpenClients } from "@/lib/supabase/admin";

/**
 * Who may open the director's dashboard (/admin): confirmed portal accounts
 * whose email is in ADMIN_EMAILS (comma-separated). Only the director today.
 */
const ADMINS = (process.env.ADMIN_EMAILS ?? "a@kmpn.agency")
  .split(/[\s,;]+/)
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const isAdminEmail = (email: string) => ADMINS.includes(email.trim().toLowerCase());

/**
 * KMPN's own accounts, which the activity log leaves out: the director, anyone
 * marked as team, and every @kmpn.agency address, marked or not. Only for the
 * log: an address alone opens nothing (that is isTeamMember and requireAdmin).
 */
export const isKmpnAccount = (email: string, team = false) =>
  team || isAdminEmail(email) || email.trim().toLowerCase().endsWith("@kmpn.agency");

/** The signed-in visitor for /admin pages, checked locally, once per request. */
const pageProfile = cache(getProfile);

/**
 * For /admin pages and actions: the signed-in director, a redirect to /login
 * when signed out, and a plain 404 for anyone else, so the page does not
 * even admit it exists.
 *
 * Pages check the session locally (fast). Actions pass `strict`, which asks
 * Supabase's auth server, so a write also notices a session signed out
 * elsewhere.
 */
/** The signed-in account as the auth server has it now, once per request. */
export const freshUser = cache(getUser);

/**
 * Whether the signed-in account is on KMPN's team (the director counts).
 * Asks the auth server, not the session token, so a mark the director takes
 * off works on the next click rather than when the token runs out.
 */
export async function isTeamMember(): Promise<boolean> {
  const user = await freshUser();
  if (!user?.email_confirmed_at) return false;
  const team = (user.app_metadata as Record<string, unknown> | undefined)?.[TEAM_FLAG] === true;
  return team || isAdminEmail(user.email ?? "");
}

/** The signed-in account when it is on KMPN's team, with its id; null for anyone else. */
export async function teamMember(): Promise<{ id: string; admin: boolean; profile: Profile } | null> {
  if (!(await isTeamMember())) return null;
  const user = await freshUser();
  return user ? { id: user.id, admin: isAdminEmail(user.email ?? ""), profile: profileOf(user) } : null;
}

/**
 * Whether the signed-in account may open every client's portal: the director,
 * and whoever on the team the director gave the clients to (the account
 * managers). Asks the auth server too, so taking it back works at once.
 */
export async function opensClients(): Promise<boolean> {
  const user = await freshUser();
  if (!user?.email_confirmed_at) return false;
  return isAdminEmail(user.email ?? "") || marksOpenClients(user.app_metadata as Record<string, unknown> | undefined);
}

/**
 * For the clients' portals, their activity log and the receipt action: a
 * redirect to /login when signed out, a plain 404 for the rest of the team.
 */
export async function requireClients(next: string): Promise<Profile> {
  const profile = await requireTeam(next);
  if (!(await opensClients())) notFound();
  return profile;
}

/**
 * For the team's pages (/team): KMPN's team and the director. A redirect to
 * /login when signed out, a plain 404 for clients. It opens no client's data:
 * that is requireClients. /admin stays the director's.
 */
export async function requireTeam(next = "/team"): Promise<Profile> {
  const user = await freshUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!(await isTeamMember())) notFound();
  return profileOf(user);
}

export async function requireAdmin({ strict = false } = {}): Promise<Profile> {
  let profile: Profile | null;
  if (strict) {
    const user = await getUser();
    profile = user ? profileOf(user) : null;
  } else {
    profile = await pageProfile();
  }
  if (!profile) redirect("/login?next=/admin");
  if (!profile.verified || !isAdminEmail(profile.email)) notFound();
  return profile;
}
