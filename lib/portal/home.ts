import "server-only";
import { cache } from "react";
import { freshUser, isAdminEmail, isTeamMember } from "@/lib/admin/auth";
import { partnerFor } from "@/lib/partners/notion";
import { getAuthClient } from "@/lib/supabase/auth";
import { sessionClaims } from "@/lib/supabase/claims";
import { requestIn, type DoorRequest, type Role } from "./doors";
import { currentClient, portalAccess, portalData } from "./session";

export type DoorsState =
  /** Not linked to anything yet: chooses a door, or waits for the answer. */
  | { kind: "door"; verified: boolean; request: DoorRequest | null }
  /** Let in since they asked: told so once, on the way to their own page. */
  | { kind: "opened"; role: Role; linkedTo: string; to: "/portal" | "/partner" | "/team" }
  /** Notion did not answer, so nobody is told they have no account. */
  | { kind: "down" };

/**
 * Whether the portal shows «الأبواب» instead of itself; null for everyone who
 * has a place already. Once per request: the layout and the page share it.
 *
 * What was asked is read from the auth server, not the session's token, so
 * the director's answer shows on the next visit. A linked client is asked
 * about only when the token says there is a request, so they wait for nothing.
 */
export const doorsState = cache(async (): Promise<DoorsState | null> => {
  const client = await currentClient();
  if (client.verified && isAdminEmail(client.email)) return null;
  const asked = async () => requestIn((await freshUser())?.app_metadata as Record<string, unknown> | undefined);
  if (!client.verified) return { kind: "door", verified: false, request: null };

  if ((await portalAccess()).linked) {
    const supabase = await getAuthClient();
    const claims = supabase ? await sessionClaims(supabase) : null;
    if (!requestIn(claims?.app) || !(await asked())) return null;
    const { customers } = await portalData();
    return { kind: "opened", role: "client", linkedTo: customers.map((c) => c.company).join("، "), to: "/portal" };
  }

  if (await isTeamMember()) {
    return (await asked()) ? { kind: "opened", role: "team", linkedTo: "", to: "/team" } : null;
  }

  const [data, partner] = await Promise.all([portalData(), partnerFor(client.email).catch(() => "unread" as const)]);
  if (data.linked) return null;
  if (data.unread || partner === "unread") return { kind: "down" };
  if (partner) {
    if (!(await asked())) return null;
    // A media buyer's row is their own name: there is no company to say they are linked to.
    return { kind: "opened", role: partner.kind, linkedTo: partner.kind === "buyer" ? "" : partner.name, to: "/partner" };
  }
  return { kind: "door", verified: true, request: await asked() };
});
