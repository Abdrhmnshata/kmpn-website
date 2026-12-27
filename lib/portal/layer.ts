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
 * The section an account needs for what a client was handed (the tabs of
 * ./client-deliveries.ts). With "Deliverables" closed for the client, that
 * comes with its "Reports", the only other section of «التسليمات».
 */
export const handedWith = (open: readonly Section[]): Section =>
  open.includes("deliverables") ? "deliverables" : "reports";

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
 * shown. Rows with a `hide` status never leave Notion.
 */
export const CATEGORIES: Record<
  Category,
  { match: RegExp; fields: string[]; hide: string[] }
> = {
  // Checked first: a "… Deliverables" database is never a project list.
  deliverables: {
    match: /deliverable/i,
    // The files are the point here (previews and downloads). Comments go on
    // the row's page, see lib/portal/notion.ts. Rows also come from the
    // shared "Client Deliverables" database, by "Client", unless "Hide from
    // Portal" is ticked; never its Internal Notes, Owner or Priority.
    fields: ["title", "Description", "Type", "Status", "Delivery Date", "Files"],
    hide: ["backlog", "cancelled"],
  },
  projects: {
    match: /project/i,
    // Not Completion (it follows Status: Delivered reads 70%), Owner,
    // Summary, Files, or the page body. Some clients' rows come from the
    // shared "Client Projects", by "Client", unless "Hide from Portal" is
    // ticked; never its Internal Notes, Team or Drive Folder.
    fields: ["title", "Status", "Dates", "Parent project"],
    hide: ["backlog", "rejected"],
  },
  meetings: {
    match: /meet/i,
    // Not Attendees, Files or links. The page body only once the notes are
    // written up (MEETING_OPEN below).
    fields: ["title", "Status", "Meeting Date", "Created"],
    hide: [],
  },
  resources: {
    match: /resource/i,
    // Not Tags, nor the page body. The client can change Description and
    // Files on any row they see (the director's rule, 2026-12-16). Some
    // clients' rows come from the shared "Client Resources" instead, by
    // "Client", unless "Hide from Portal" is ticked; never its Internal Notes.
    fields: ["title", "Status", "Due Date", "Description", "Files"],
    hide: ["cancelled", "backlog"],
  },
};

/**
 * A meeting's own page in the portal (/portal/meetings/<id>). The
 * director's rule (2026-12-14): every meeting is listed, and one opens once
 * its status is "Closed & Noted", the team's sign-off that the notes are
 * written up; the client then reads the Notion page as the team wrote it.
 * "Closed & Notes In Progress", "Planning" and a meeting without a status
 * are listed but don't open, and their page is never read.
 *
 * Of an open meeting's page, only its text reaches the client: paragraphs,
 * headings, lists, to-dos, quotes, callouts, toggles, tables, dividers.
 * Never files, images, videos, embeds, bookmarks, sub-pages or databases,
 * nor where a link points, nor the transcript (MEETING_SKIP), nor a line
 * that mentions a password (MEETING_SECRET).
 */
export const MEETING_OPEN = ["closed & noted"];

export const meetingOpens = (status: string) => MEETING_OPEN.includes(status.trim().toLowerCase());

/** Never read: the recording's transcript (a toggle or a heading over it, and what is under it). */
export const MEETING_SKIP = /transcript|تفريغ|ترانسكر/i;

/** A line of transcript pasted in the page ("[00:01] Name: …") is left out too. */
export const MEETING_TRANSCRIPT_LINE = /^\s*\[\d{1,2}:\d{2}(?::\d{2})?\]/;

/** A line that mentions a password never leaves Notion, nor anything under it. */
export const MEETING_SECRET = /credential|password|passcode|\bpass\b|باسورد|كلمة (ال)?سر|كلمة المرور/i;

export function categoryOf(title: string): Category | null {
  if (NEVER.test(title)) return null;
  for (const [cat, rule] of Object.entries(CATEGORIES) as [Category, (typeof CATEGORIES)[Category]][]) {
    if (rule.match.test(title)) return cat;
  }
  return null;
}
