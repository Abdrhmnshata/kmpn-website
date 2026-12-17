import { SECTIONS, SECTION_OPTION, type Section } from "./layer";

/**
 * What one linked account may see of a client, when the director gave it less
 * than the client's whole portal (an employee who only needs some resources).
 *
 * It sits next to the address in KC "Portal Emails", in square brackets:
 *
 *   owner@client.com, ahmed@client.com [Projects, Resources: 90de76671e7a 4f1b…]
 *
 * An address without brackets sees everything the client sees. Kept in the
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
};

/** An address in "Portal Emails"; `access` is null when it sees all the client sees. */
export type PortalAccount = { email: string; access: AccountAccess | null };

/** A resource in the column: the last 12 digits of its Notion id, the part that differs between rows. */
export const resourceKey = (id: string) => id.replace(/-/g, "").toLowerCase().slice(-12);

export const isResourceKey = (value: string) => /^[0-9a-f]{12}$/.test(value);

/** More than this in one account's list, and giving it all resources is the better choice. */
export const RESOURCES_MAX = 100;

const PARTS = /\[([^\]]*)(?:\]|$)|[^\s,;،[\]]+@[^\s,;،[\]]+/g;

function readAccess(spec: string): AccountAccess {
  const sections = new Set<Section>();
  let resources: string[] | null = null;
  for (const part of spec.split(/[,;،]/)) {
    const [name, ...rest] = part.split(":");
    const section = SECTIONS.find((s) => SECTION_OPTION[s].toLowerCase() === name.trim().toLowerCase());
    if (!section) continue;
    sections.add(section);
    if (section === "resources" && rest.length) {
      resources = rest.join(" ").toLowerCase().split(/\s+/).filter(isResourceKey);
    }
  }
  return { sections: SECTIONS.filter((s) => sections.has(s)), resources };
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
      const parts = access.sections.map((s) =>
        s === "resources" && access.resources ? `${SECTION_OPTION[s]}: ${access.resources.join(" ")}` : SECTION_OPTION[s],
      );
      return `${email} [${parts.join(", ")}]`;
    })
    .join(", ");
}

/** Whether an account with this access may see a section (when the client has it open). */
export const grants = (access: AccountAccess | null, section: Section) => !access || access.sections.includes(section);
