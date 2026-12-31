import "server-only";
import { createClient } from "@supabase/supabase-js";
import { REQUEST_FLAG, requestIn, type DoorRequest } from "@/lib/portal/doors";

/**
 * Supabase with the service-role key, for the director's dashboard only:
 * it lists every portal account. The key bypasses all access rules, so it
 * lives in SUPABASE_SERVICE_ROLE_KEY (server-only, never NEXT_PUBLIC_) and
 * nothing here may ever reach a client component.
 */
export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const isAdminApiConfigured = () => Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());

export type Signup = {
  id: string;
  email: string;
  name: string;
  company: string;
  phone: string;
  verified: boolean;
  created: string;
  lastSignIn: string | null;
  /** On KMPN's team: its pages and the tools it was given (see lib/admin/auth.ts). */
  team: boolean;
  /** On the team and given the clients: may open every client's portal, read-only, and the activity log. */
  clients: boolean;
  /** What they asked to be, from «الأبواب»; null once they are in, or if they never asked. */
  request: DoorRequest | null;
};

/**
 * The team mark lives in app_metadata, which only the service role can write:
 * an account cannot give itself the mark the way it can edit its own name.
 */
export const TEAM_FLAG = "kmpn_team";

/** Beside the team mark, for the account managers: every client's portal and the activity log. */
export const CLIENTS_FLAG = "kmpn_clients";

/** Whether these marks open the clients' portals. Being on the team is not enough, and neither is the clients' mark alone. */
export const marksOpenClients = (app: Record<string, unknown> | undefined) =>
  app?.[TEAM_FLAG] === true && app?.[CLIENTS_FLAG] === true;

/** Supabase merges what it is sent into app_metadata: a mark left out stays as it was, and null takes one off. */
async function mark(id: string, marks: Record<string, boolean | DoorRequest | null>): Promise<void> {
  const supabase = adminClient();
  if (!supabase) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  const { error } = await supabase.auth.admin.updateUserById(id, { app_metadata: marks });
  if (error) throw error;
}

/** Marks or unmarks one account as on KMPN's team. Off the team, the clients go too: they never come back on their own. */
export const setTeamMember = (id: string, on: boolean) =>
  mark(id, on ? { [TEAM_FLAG]: true } : { [TEAM_FLAG]: false, [CLIENTS_FLAG]: false });

/** Opens or closes every client's portal for one account; opening puts it on the team. */
export const setClientsAccess = (id: string, on: boolean) =>
  mark(id, on ? { [TEAM_FLAG]: true, [CLIENTS_FLAG]: true } : { [CLIENTS_FLAG]: false });

/** What an account asked to be; null takes the request away. */
export const setRequest = (id: string, request: DoorRequest | null) => mark(id, { [REQUEST_FLAG]: request });

/** Every portal account, newest first; null when the key is not set. */
export async function listSignups(): Promise<Signup[] | null> {
  const supabase = adminClient();
  if (!supabase) return null;
  const users: Signup[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    for (const u of data.users) {
      const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
      users.push({
        id: u.id,
        email: (u.email ?? "").toLowerCase(),
        name: str(meta.full_name),
        company: str(meta.company),
        phone: str(meta.phone),
        verified: Boolean(u.email_confirmed_at),
        created: u.created_at,
        lastSignIn: u.last_sign_in_at ?? null,
        team: (u.app_metadata as Record<string, unknown> | undefined)?.[TEAM_FLAG] === true,
        clients: marksOpenClients(u.app_metadata as Record<string, unknown> | undefined),
        request: requestIn(u.app_metadata as Record<string, unknown> | undefined),
      });
    }
    if (data.users.length < 200) break;
  }
  return users.sort((a, b) => b.created.localeCompare(a.created));
}

export type PartnerRequest = {
  id: string;
  name: string;
  company: string;
  phone: string;
  /** "شراكة إحالة" / "شراكة حلول" / "ميديا باير". */
  track: string;
  service: string;
  created: string;
};

/**
 * Partner program applications from /partners, newest first; null when the
 * key is not set. They sit in contact_leads with source "website-partners";
 * the form writes the partnership type and the service into `message`.
 */
export async function listPartnerRequests(): Promise<PartnerRequest[] | null> {
  const supabase = adminClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("contact_leads")
    .select("id, name, phone, company, message, created_at")
    .eq("source", "website-partners")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  const field = (msg: string, label: string) =>
    msg.match(new RegExp(`${label}:\s*(.+)`))?.[1]?.trim() ?? "";
  return (data ?? []).map((r) => {
    const msg = r.message ?? "";
    return {
      id: r.id,
      name: r.name ?? "",
      company: r.company ?? "",
      phone: r.phone ?? "",
      track: field(msg, "نوع الشراكة"),
      service: field(msg, "مجال الخدمة"),
      created: r.created_at,
    };
  });
}
