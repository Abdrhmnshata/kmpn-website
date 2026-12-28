import { SECTIONS, SECTION_OPTION, type Section } from "./layer";

/**
 * What one linked account may see of a client, when the director gave it less
 * than the client's whole portal (an employee who only needs some resources).
 *
 * It sits next to the address in KC "Portal Emails", in square brackets:
 *
 *   owner@client.com, ahmed@client.com [Projects, Resources: 90de76671e7a 4f1b…]
 *   sara@client.com [Deliverables: 7c1e0a5b22d4]
 *
 * An address without brackets sees everything the client sees; empty
 * brackets, no section at all: only the solutions given to the account
 * itself (lib/solutions/shares.ts). Kept in the
 * same column on purpose: linking an account and limiting it are one write,
 * and a limit cannot go missing while the link stays. Anything in the
 * brackets that is not understood opens nothing.
 *
 * Pure text in and out, shared by the server and the director's forms.
 */
export type AccountAccess = {
  sections: Section[];
  /** The only resources shown (resourceKey), or null for all of the client's. */
  resources: string[] | null;
  /**
   * The only deliverables shown (deliverableKey), or null for all of them.
   * Written after "Deliverables", or after "Reports" for a client whose
   * deliverables come with its reports (handedWith in ./layer.ts).
   */
  deliverables: string[] | null;
};

/** An address in "Portal Emails"; `access` is null when it sees all the client sees. */
export type PortalAccount = { email: string; access: AccountAccess | null };

/** A resource in the column: the last 12 digits of its Notion id, the part that differs between rows. */
export const resourceKey = (id: string) => id.replace(/-/g, "").toLowerCase().slice(-12);

export const isResourceKey = (value: string) => /^[0-9a-f]{12}$/.test(value);

/**
 * A deliverable in the column: its Notion row, like a resource, or the name
 * ./client-deliveries.ts gives one that has no row ("arbah-timeline").
 */
export const deliverableKey = (item: { page?: string; key: string }) => (item.page ? resourceKey(item.page) : item.key);

export const isDeliverableKey = (value: string) => isResourceKey(value) || /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/.test(value);

/** More than this in one account's list, and giving it all of them is the better choice. */
export const PICKS_MAX = 100;

const PARTS = /\[([^\]]*)(?:\]|$)|[^\s,;،[\]]+@[^\s,;،[\]]+/g;

function readAccess(spec: string): AccountAccess {
  const sections = new Set<Section>();
  let resources: string[] | null = null;
  let deliverables: string[] | null = null;
  for (const part of spec.split(/[,;،]/)) {
    const [name, ...rest] = part.split(":");
    const section = SECTIONS.find((s) => SECTION_OPTION[s].toLowerCase() === name.trim().toLowerCase());
    if (!section) continue;
    sections.add(section);
    if (!rest.length) continue;
    const keys = rest.join(" ").toLowerCase().split(/\s+/);
    if (section === "resources") resources = keys.filter(isResourceKey);
    if (section === "deliverables" || section === "reports") {
      deliverables = [...(deliverables ?? []), ...keys.filter(isDeliverableKey)];
    }
  }
  return { sections: SECTIONS.filter((s) => sections.has(s)), resources, deliverables };
}

/** The accounts in "Portal Emails", in order. An address written twice keeps its limit. */
export function readAccounts(column: string): PortalAccount[] {
  const accounts: PortalAccount[] = [];
  let last: PortalAccount | undefined;
  for (const [token, spec] of column.matchAll(PARTS)) {
    if (spec !== undefined) {
      if (last) last.access = readAccess(spec);
      continue;
    }
    const email = token.toLowerCase();
    last = accounts.find((a) => a.email === email);
    if (!last) accounts.push((last = { email, access: null }));
  }
  return accounts;
}

/** The column's text for these accounts: what readAccounts reads back. */
export function writeAccounts(accounts: PortalAccount[]): string {
  return accounts
    .map(({ email, access }) => {
      if (!access) return email;
      const carrier = access.sections.includes("deliverables") ? "deliverables" : "reports";
      const parts = access.sections.map((s) => {
        const keys = s === "resources" ? access.resources : s === carrier ? access.deliverables : null;
        return keys ? `${SECTION_OPTION[s]}: ${keys.join(" ")}` : SECTION_OPTION[s];
      });
      return `${email} [${parts.join(", ")}]`;
    })
    .join(", ");
}

/** Whether an account with this access may see a section (when the client has it open). */
export const grants = (access: AccountAccess | null, section: Section) => !access || access.sections.includes(section);

/**
 * Whether it sees the client's reports. Deliverables picked one by one from a
 * client whose deliverables come with its reports are only those: no reports.
 */
export const grantsReports = (access: AccountAccess | null) =>
  grants(access, "reports") && (!access?.deliverables || access.sections.includes("deliverables"));

/** What is left of a list for an account given only some of it; `picked` is null (or not set) for all. */
export const onlyPicked = <T>(items: T[], picked: string[] | null | undefined, key: (item: T) => string) =>
  picked ? items.filter((item) => picked.includes(key(item))) : items;
