import "server-only";
import { cache } from "react";
import { getAuthClient, requireUser } from "@/lib/supabase/auth";
import { sessionClaims } from "@/lib/supabase/claims";
import { TEAM_FLAG, marksOpenClients } from "@/lib/supabase/admin";
import type { Section } from "./layer";
import { getPortalAccess, getPortalData } from "./notion";

/** The signed-in client, once per request (layout and page share it). */
export const currentClient = cache(() => requireUser());

/** The signed-in account's id, from its verified session; null when signed out. */
export const currentAccountId = cache(async (): Promise<string | null> => {
  const supabase = await getAuthClient();
  return supabase ? ((await sessionClaims(supabase))?.id ?? null) : null;
});

/**
 * What the session says of KMPN's team: "clients" for who opens the clients'
 * portals. Only for naming the link to /team, which asks the auth server itself.
 */
export const onTeam = cache(async (): Promise<"clients" | "team" | null> => {
  const supabase = await getAuthClient();
  const app = supabase ? (await sessionClaims(supabase))?.app : undefined;
  if (marksOpenClients(app)) return "clients";
  return app?.[TEAM_FLAG] === true ? "team" : null;
});

/**
 * The client's Notion data, once per request. An unconfirmed email sees
 * nothing: anyone can sign up with any address, so the address must be
 * proven before it unlocks a customer's projects and invoices.
 */
export const portalData = cache(async () => {
  const client = await currentClient();
  return getPortalData(client.verified ? client.email : "");
});

/** Which sections the signed-in client may open, once per request. */
export const portalAccess = cache(async () => {
  const client = await currentClient();
  return getPortalAccess(client.verified ? client.email : "");
});

/** False when this section is closed for the signed-in client («قريبًا»). */
export async function sectionOpen(section: Section) {
  return (await portalAccess()).open.includes(section);
}
