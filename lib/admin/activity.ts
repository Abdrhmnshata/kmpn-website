import "server-only";
import { isAdminEmail } from "@/lib/admin/auth";
import { activitySources } from "@/lib/admin/data";
import type { AdminClient } from "@/lib/portal/notion";
import type { Signup } from "@/lib/supabase/admin";
import type { VisitSummary } from "@/lib/supabase/visits";

/**
 * «سجل النشاط»: which clients opened their portal, first and last time, and
 * from where. Clients and the emails that may open their portal come from KC;
 * the accounts and the visits from Supabase. KMPN's own accounts are left out.
 */

export type ActivityAccount = {
  email: string;
  name: string;
  /** null: the email may open the portal, but nobody signed up with it. */
  userId: string | null;
  verified: boolean;
  /** null with a lastAt: entered before the log, when for the first time is not known. */
  firstAt: string | null;
  lastAt: string | null;
  /** null: entered before the log was set up, how often is not known. */
  visits: number | null;
  /** The latest visit the log itself recorded. */
  seen: VisitSummary | null;
};

/**
 * recent: opened it in the last 7 days. quiet: did before that. never: has
 * emails on the portal, none of them ever entered. off: an active contract
 * with no email on the portal.
 */
export type ActivityState = "recent" | "quiet" | "never" | "off";

export type ActivityClient = {
  client: AdminClient;
  accounts: ActivityAccount[];
  lastAt: string | null;
  state: ActivityState;
};

const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

const later = (a: string | null, b: string | null) =>
  !a ? b : !b ? a : new Date(a).getTime() >= new Date(b).getTime() ? a : b;

const earlier = (a: string, b: string | null) => (b && new Date(b).getTime() < new Date(a).getTime() ? b : a);

const isOurs = (s: Signup) => s.team || isAdminEmail(s.email);

function account(email: string, signup: Signup | undefined, seen: VisitSummary | undefined): ActivityAccount {
  // Supabase keeps each account's latest sign-in, which covers one the log
  // missed (from before it, or a browser that blocks it).
  const signIn = signup?.lastSignIn ?? null;
  return {
    email,
    name: signup?.name ?? "",
    userId: signup?.id ?? null,
    verified: signup?.verified ?? false,
    firstAt: seen ? earlier(seen.first_at, signIn) : null,
    lastAt: later(seen?.last_at ?? null, signIn),
    visits: seen?.visits ?? (signIn ? null : 0),
    seen: seen?.device_type ? seen : null,
  };
}

export async function activitySnapshot() {
  const errors: string[] = [];
  const guard = async <T,>(label: string, fallback: T, run: () => Promise<T>) => {
    try {
      return await run();
    } catch (err) {
      console.error(`[activity] ${label}:`, err instanceof Error ? err.message : err);
      errors.push(label);
      return fallback;
    }
  };
  const [all, signups, visits] = await Promise.all([
    guard("العملاء من نوشن", [] as AdminClient[], activitySources.clients),
    guard("الحسابات من Supabase", null as Signup[] | null, activitySources.signups),
    guard("الزيارات من Supabase", [] as VisitSummary[] | null, activitySources.visits),
  ]);

  const signupOf = new Map((signups ?? []).map((s) => [s.email, s]));
  const visitsOf = new Map((visits ?? []).map((v) => [v.user_id, v]));
  const accountOf = (email: string) => {
    const signup = signupOf.get(email);
    return account(email, signup, signup && visitsOf.get(signup.id));
  };

  const clients = all
    .filter((c) => !c.internal && (c.emails.length || c.status.trim().toLowerCase() === "active"))
    .map((client): ActivityClient => {
      const accounts = client.emails
        .filter((e) => {
          const signup = signupOf.get(e);
          return signup ? !isOurs(signup) : !isAdminEmail(e);
        })
        .map(accountOf)
        .sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? ""));
      const lastAt = accounts.reduce<string | null>((last, a) => later(last, a.lastAt), null);
      const state: ActivityState = !accounts.length
        ? "off"
        : !lastAt
          ? "never"
          : Date.now() - new Date(lastAt).getTime() <= RECENT_MS
            ? "recent"
            : "quiet";
      return { client, accounts, lastAt, state };
    })
    // Latest first; those who never entered after them, then those not on the portal.
    .sort(
      (a, b) =>
        Number(a.state === "off") - Number(b.state === "off") ||
        (b.lastAt ?? "").localeCompare(a.lastAt ?? "") ||
        a.client.company.localeCompare(b.client.company),
    );

  const linked = new Set(all.flatMap((c) => c.emails));
  return {
    clients,
    /** Accounts no client is linked to yet: the director's to sort out, not the team's. */
    unlinked: (signups ?? [])
      .filter((s) => s.verified && !isOurs(s) && !linked.has(s.email))
      .map((s) => accountOf(s.email))
      .sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? "")),
    /** False without SUPABASE_SERVICE_ROLE_KEY: nothing can be said about who entered. */
    hasKey: signups !== null || errors.length > 0,
    /** False until supabase/migrations/0002_portal_visits.sql is run. */
    hasLog: visits !== null,
    errors,
  };
}

/** One account of the log by its id, and its clients; null when it is not in it. */
export async function activityAccount(userId: string, { withUnlinked }: { withUnlinked: boolean }) {
  const { clients, unlinked } = await activitySnapshot();
  const own = clients.filter((c) => c.accounts.some((a) => a.userId === userId));
  const found =
    own[0]?.accounts.find((a) => a.userId === userId) ??
    (withUnlinked ? unlinked.find((a) => a.userId === userId) : undefined);
  return found ? { account: found, companies: own.map((c) => c.client.company) } : null;
}
