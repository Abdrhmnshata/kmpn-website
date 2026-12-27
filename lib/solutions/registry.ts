import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { unstable_cache } from "next/cache";
import { isNotionConfigured, notionQuery, type NotionPage } from "@/lib/portal/notion";

/**
 * «KMPN Tech Solutions» in Notion (AI Hub): every solution KMPN built, its
 * state and what is left. The team keeps it there; the portal only reads it.
 * The «KMPN Portal» integration must be connected to that database.
 */

const SOURCE = process.env.NOTION_SOLUTIONS_DS ?? "439c45aa-cc37-81e2-96c4-000ba16e409f";
const FRESH_SECONDS = 300;

export const STATUSES = ["Live", "Building", "Built - not live", "Paused", "Idea"] as const;
export type SolutionStatus = (typeof STATUSES)[number];

export type Solution = {
  id: string;
  name: string;
  what: string;
  status: SolutionStatus;
  department: string;
  teams: string[];
  usedFor: string[];
  next: string;
  /** Where it opens: a page of this portal, or a full address. */
  href: string | null;
  /** Its "Portal" tag is Active: people open it on the portal. Nothing else can be shared with a client. */
  onPortal: boolean;
  verticals: string[];
};

/** Solutions that are pages of this portal, by their Notion row: these open here, whatever the row's Link says. */
export const CREATIVE = "439c45aacc37811384d8c1a181e37e83";
export const FAWRY = "440c45aacc3780278c43d60f55020f03";
const INSIDE: Record<string, string> = {
  [CREATIVE]: "/team/solutions/creative-reporting",
  [FAWRY]: "/team/solutions/fawry",
  "439c45aacc378180b6e8d9ea4ddd987d": "/team/hr",
  "439c45aacc37810db01af4e0ee8f165e": "/team",
};

/** A text column's plain words; the title is asked for as "title", whatever it is called. */
function words(row: NotionPage, name: string) {
  const p = name === "title" ? Object.values(row.properties).find((x) => x.type === "title") : row.properties[name];
  return (p?.title ?? p?.rich_text ?? [])
    .map((t) => t.plain_text)
    .join("")
    .trim();
}

/** The solutions that are tabs on /team/solutions, in order; `path` is under it. */
export const TABS = [
  { id: CREATIVE, path: "creative-reporting", label: "Creative reporting" },
  { id: FAWRY, path: "fawry", label: "أكواد فوري" },
] as const;

/** The pages clients have for a solution that is part of the portal; the rest of INSIDE is for the team alone. */
export const CLIENT_PAGE: Record<string, string> = {
  [CREATIVE]: "/portal/tools/creative-reporting",
  [FAWRY]: "/portal/tools/fawry",
};

/** Their names in the client's menu. */
export const CLIENT_LABEL: Record<string, string> = {
  [CREATIVE]: "أداء المحتوى",
  [FAWRY]: "شحن الإعلانات",
};

/** What a client would open for this solution, or null when it cannot be shared. */
export const clientHref = (s: Pick<Solution, "id" | "href" | "onPortal">) =>
  !s.onPortal ? null : (CLIENT_PAGE[s.id] ?? (s.href?.startsWith("https://") ? s.href : null));

export type Registry = { solutions: Solution[]; problem: null | "setup" | "unread" };

const read = unstable_cache(
  async (): Promise<Solution[]> => {
    const rows = await notionQuery(SOURCE);
    return rows.map((row) => {
      const many = (name: string) => (row.properties[name]?.multi_select ?? []).map((o) => o.name);
      const status = row.properties.Status?.status?.name;
      const link = row.properties.Link?.url ?? "";
      return {
        id: row.id.replace(/-/g, ""),
        name: words(row, "title"),
        what: words(row, "What it does"),
        status: STATUSES.find((s) => s === status) ?? "Idea",
        department: row.properties.Department?.select?.name ?? "",
        teams: many("Team"),
        usedFor: many("Used for"),
        next: words(row, "Next step"),
        href: INSIDE[row.id.replace(/-/g, "")] ?? (/^https:\/\//.test(link) ? link : null),
        onPortal: row.properties.Portal?.status?.name === "Active",
        verticals: many("Vertical"),
      };
    });
  },
  ["solutions-v2"],
  { revalidate: FRESH_SECONDS, tags: ["solutions"] },
);

export async function listSolutions(): Promise<Registry> {
  try {
    if (!isNotionConfigured()) throw Object.assign(new Error("NOTION_PORTAL_TOKEN is not set"), { status: 404 });
    return { solutions: (await read()).filter((s) => s.name), problem: null };
  } catch (err) {
    const status = (err as { status?: number } | null)?.status;
    if (process.env.NODE_ENV !== "production") {
      // A copy kept by hand for working without the connection.
      const copy = await readFile(path.join(process.cwd(), ".data", "solutions.json"), "utf8").catch(() => null);
      if (copy) return { solutions: JSON.parse(copy) as Solution[], problem: null };
    }
    console.error("[solutions]", err instanceof Error ? err.message : err);
    // 404 and 403: the database is not shared with the integration.
    return { solutions: [], problem: status === 404 || status === 403 ? "setup" : "unread" };
  }
}
