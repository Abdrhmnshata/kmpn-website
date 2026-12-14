/**
 * The client-portal data layer: the only Notion data that may reach a
 * client's account. Anything not listed here stays in Notion. Agreed with
 * the team on 2026-11-16.
 *
 * Two sources per client:
 *   KC         the client's row in "KC - Master Customers" (internal master)
 *              and the databases under its page;
 *   Dashboard  the page linked in the row's "Dashboard" field (what the team
 *              already shows the client), for databases that live there.
 *
 * Notion's API cannot read a linked view, only the original database. So
 * the portal reads the originals under the client's own KC page and its own
 * dashboard, and never follows a view into another client's data.
 */

/** Fields of the KC row the portal reads (everything else stays). */
export const CUSTOMER_FIELDS = ["Company", "Status", "Active Projects", "Date"] as const;

/** Pages and databases the portal never walks into or reads. */
export const NEVER = /credential|password|passwords|\bpass\b|باسورد|internal|داخلي|invoice|فاتور/i;

export type Category = "deliverables" | "projects" | "meetings" | "resources";

/** The portal sections a client can be given, in menu order. */
export const SECTIONS = [
  "projects",
  "reports",
  "resources",
  "meetings",
  "support",
  "deliverables",
  "invoices",
  "contracts",
] as const;
export type Section = (typeof SECTIONS)[number];
export const isSection = (key: string): key is Section => (SECTIONS as readonly string[]).includes(key);

/** Each section's option in the KC "Portal Sections" multi-select. */
export const SECTION_OPTION: Record<Section, string> = {
  projects: "Projects",
  reports: "Reports",
  resources: "Resources",
  meetings: "Meetings",
  support: "Support",
  deliverables: "Deliverables",
  invoices: "Invoices",
  contracts: "Contracts",
};

/**
 * Sections closed by default: a client whose KC row has nothing picked in
 * "Portal Sections" sees them as «قريبًا». The director opens or closes
 * sections per client from /admin/clients.
 */
export const SOON: readonly Section[] = ["deliverables", "invoices", "contracts"];
export const DEFAULT_OPEN: Section[] = SECTIONS.filter((s) => !SOON.includes(s));

/**
 * The sections open for a signed-in client: everything their KC rows picked,
 * and the default set for a row with nothing picked. A section not open is
 * shown as «قريبًا» and never read from Notion.
 */
export function openFor(picked: (Section[] | null)[]): Section[] {
  if (!picked.length) return DEFAULT_OPEN;
  const open = new Set<Section>();
  for (const sections of picked) for (const s of sections ?? DEFAULT_OPEN) open.add(s);
  return SECTIONS.filter((s) => open.has(s));
}

/**
 * Contracts & proposals: rows of "KMPN Dev Tasks" (Business Dev.) with
 * *Portal* ticked and the client in *Customer*. Only these fields leave
 * Notion; never the page body, assignees or other tasks.
 */
export const CONTRACT_FIELDS = ["Task name", "Portal Type", "Status", "Due date", "Files & media"] as const;

/**
 * Which databases count as what, by title, and which of their fields may be
 * shown. Rows with a `hide` status never leave Notion, and where `only` is
 * set, neither does a row with any other status (or none).
 */
export const CATEGORIES: Record<
  Category,
  { match: RegExp; fields: string[]; hide: string[]; only?: string[] }
> = {
  // Checked first: a "… Deliverables" database is never a project list.
  deliverables: {
    match: /deliverable/i,
    // The files are the point here (previews and downloads). Edit requests
    // are Notion comments on the row's page, see lib/portal/notion.ts.
    fields: ["title", "Type", "Status", "Delivery Date", "Files"],
    hide: ["backlog", "cancelled"],
  },
  projects: {
    match: /project/i,
    // Not Completion (it follows Status: Delivered reads 70%), Owner,
    // Summary, Files, or the page body.
    fields: ["title", "Status", "Dates", "Parent project"],
    hide: ["backlog", "rejected"],
  },
  meetings: {
    match: /meet/i,
    // Not Attendees, Files, links, or the team's notes in the page body. A
    // meeting's own page shows two sections of the body and nothing else:
    // the agenda and the agreements (see MEETING_SECTIONS below).
    fields: ["title", "Status", "Meeting Date", "Created"],
    hide: [],
    // The director's rule (2026-12-14): a meeting reaches the client once
    // its notes are written up. "Closed & Notes In Progress", "Planning" and
    // databases without a Status field stay in Notion.
    only: ["closed & noted"],
  },
  resources: {
    match: /resource/i,
    // Not Files or Tags.
    fields: ["title", "Status", "Due Date"],
    hide: ["cancelled", "backlog"],
  },
};

/**
 * A meeting's page in the portal (/portal/meetings/<id>) shows only these
 * two sections of the Notion page body; the rest of the body (the team's
 * notes, summaries, action items, the transcript) stays in Notion.
 *
 * A section starts at its label: a heading, a short line that is all bold,
 * or a toggle, on the page or inside a callout, column or toggle (and, on a
 * page where neither is found that way, under a list item). The team
 * writes them as «Agenda» / «Agreements» (often in a callout, or as
 * «Agreements & Requirements from …»), and the meeting minutes as «القرارات».
 * A section runs to the next heading of its level or above, a divider,
 * another section's label, or the end of its callout; a toggle label holds
 * its section inside. Only the first of each is shown.
 *
 * Shown as text only: lists, to-dos, short headings and tables. Never
 * files, images, embeds or where a link points, and never a line that
 * mentions a password, nor anything under it.
 */
export const MEETING_SECTIONS = {
  agenda: /agenda|أجند|اجند|جدول الأعمال/i,
  agreements: /agreement|اتفا|القرارات|\bdecisions?\b/i,
};

/** Other sections' labels: each ends an agenda or agreements running into it. */
export const MEETING_OTHER =
  /output|مخرجات|\bnotes?\b|ملاحظ|action items|المسؤوليات|next steps|الخطوات|required from|المطلوب|معلّق|معلق|summary|ملخ/i;

/** Never opened when looking for the two sections: the recording's transcript. */
export const MEETING_SKIP = /transcript|تفريغ|ترانسكر/i;

/** A line that mentions a password never leaves Notion, nor anything under it. */
export const MEETING_SECRET = /credential|password|passcode|\bpass\b|باسورد|كلمة (ال)?سر|كلمة المرور/i;

export function categoryOf(title: string): Category | null {
  if (NEVER.test(title)) return null;
  for (const [cat, rule] of Object.entries(CATEGORIES) as [Category, (typeof CATEGORIES)[Category]][]) {
    if (rule.match.test(title)) return cat;
  }
  return null;
}
