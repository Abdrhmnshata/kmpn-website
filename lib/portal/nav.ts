import { handedWith, isSection, type Section } from "./layer";

/**
 * The portal menu, in the site header: the dashboard, two dropdown groups
 * and the account page. Sections not open for a client show as «قريبًا»
 * (see SOON and openFor in ./layer.ts).
 */
export type NavItem = { href: string; label: string; key: string };
export type MenuGroup = { key: string; label: string; children: NavItem[] };
export type MenuEntry = NavItem | MenuGroup;

export const isGroup = (entry: MenuEntry): entry is MenuGroup => "children" in entry;

export const PORTAL_MENU: MenuEntry[] = [
  { key: "dashboard", href: "/portal", label: "اللوحة" },
  {
    key: "work",
    label: "المشاريع",
    children: [
      { key: "projects", href: "/portal/projects", label: "المشاريع الحالية" },
      { key: "deliverables", href: "/portal/deliverables", label: "التسليمات" },
      { key: "resources", href: "/portal/resources", label: "الموارد المطلوبة" },
    ],
  },
  {
    key: "manage",
    label: "إدارة الحساب",
    children: [
      { key: "invoices", href: "/portal/invoices", label: "الفواتير" },
      { key: "contracts", href: "/portal/contracts", label: "العقود" },
      { key: "meetings", href: "/portal/meetings", label: "الاجتماعات" },
      { key: "support", href: "/portal/support", label: "الدعم الفني" },
    ],
  },
  { key: "account", href: "/portal/account", label: "حسابي" },
];

/** Every page in menu order: the «قريبًا» strip, the previews' tabs. */
export const PORTAL_NAV: NavItem[] = PORTAL_MENU.flatMap((entry) => (isGroup(entry) ? entry.children : [entry]));

/**
 * Pages that hold more than one section: «التسليمات» has the ad reports
 * (section "reports") and the content library (section "deliverables") as
 * tabs, and opens when either of them is open.
 */
const PAGE_SECTIONS: Partial<Record<string, Section[]>> = {
  deliverables: ["reports", "deliverables"],
};

/** False when a menu page is «قريبًا» for the client: none of its sections is open. */
export function pageOpen(key: string, open: readonly string[]) {
  const sections = PAGE_SECTIONS[key] ?? (isSection(key) ? [key] : null);
  return !sections || sections.some((s) => open.includes(s));
}

/**
 * True when a closed page was not given to this account (`withheld`,
 * lib/portal/access.ts): it is left out of the menu, not shown as «قريبًا».
 */
export function pageWithheld(key: string, open: readonly string[], withheld: readonly string[]) {
  const sections = PAGE_SECTIONS[key] ?? (isSection(key) ? [key] : []);
  return !pageOpen(key, open) && sections.length > 0 && sections.every((s) => withheld.includes(s));
}

/** Each section's name for the director (/admin/clients): where the client sees it. */
export const SECTION_LABEL: Record<Section, string> = {
  projects: "المشاريع الحالية",
  reports: "التسليمات · تقارير الإعلانات",
  resources: "الموارد المطلوبة",
  meetings: "الاجتماعات",
  support: "الدعم الفني",
  deliverables: "التسليمات · مكتبة المحتوى الإعلاني",
  invoices: "الفواتير",
  contracts: "العقود",
};

/** The same in one word, for the director's lists. */
const SECTION_SHORT: Record<Section, string> = {
  projects: "المشاريع",
  reports: "التقارير",
  resources: "الموارد",
  meetings: "الاجتماعات",
  support: "الدعم",
  deliverables: "التسليمات",
  invoices: "الفواتير",
  contracts: "العقود",
};

/** A section's short name for a client with these sections open: what else it carries is said (handedWith). */
export const sectionShort = (section: Section, open: readonly Section[]) =>
  section === "reports" && handedWith(open) === "reports" ? "التسليمات والتقارير" : SECTION_SHORT[section];

/* ------------------------------------------------------------ rail ---- */

/**
 * The portal's own app shell (components/portal/PortalShell.tsx): a rail of
 * icons on wide screens, each group opening a panel beside it, and a bottom
 * bar with «الكل» on phones. A link whose section is closed shows «قريبًا»
 * (pageOpen); a group with nothing open is dimmed.
 */
export type RailIcon = "home" | "projects" | "resources" | "meetings" | "deliverables" | "finance" | "support" | "tools";
export type RailItem = { key: string; label: string; icon: RailIcon; href: string; children?: NavItem[] };

export const PORTAL_RAIL: RailItem[] = [
  { key: "dashboard", label: "الرئيسية", icon: "home", href: "/portal" },
  // What the client follows day to day, each a link of its own, in the director's order.
  { key: "projects", label: "المشاريع", icon: "projects", href: "/portal/projects" },
  { key: "resources", label: "الموارد المطلوبة", icon: "resources", href: "/portal/resources" },
  { key: "meetings", label: "الاجتماعات", icon: "meetings", href: "/portal/meetings" },
  // One link: the page's tabs follow what each client was handed (components/portal/Deliveries.tsx).
  { key: "deliverables", label: "التسليمات", icon: "deliverables", href: "/portal/deliverables" },
  {
    key: "money",
    label: "المالية",
    icon: "finance",
    href: "/portal/invoices",
    children: [
      { key: "invoices", href: "/portal/invoices", label: "الفواتير" },
      { key: "contracts", href: "/portal/contracts", label: "العقود" },
    ],
  },
  { key: "support", label: "الدعم", icon: "support", href: "/portal/support" },
];

/** Only for a client the director shared a solution with (lib/solutions/shares.ts). */
export type ToolsLink = { label: string; href: string } | null;

/** The page that stands for the home when an account has no section at all, only solutions: its home would be empty. */
export const onlyTools = (open: readonly string[], tools: ToolsLink) => (tools && !open.length ? tools.href : null);

/**
 * The rail without what this account was not given. A group left with one
 * page becomes that page: «المالية» over nothing but the contracts becomes
 * «العقود».
 */
export function railFor(open: readonly string[], withheld: readonly string[], tools: ToolsLink = null): RailItem[] {
  if (tools && onlyTools(open, tools)) return [{ key: "tools", icon: "tools", ...tools }];
  if (tools) return [...railFor(open, withheld), { key: "tools", icon: "tools", ...tools }];
  if (!withheld.length) return PORTAL_RAIL;
  return PORTAL_RAIL.flatMap((item) => {
    if (!item.children) return pageWithheld(item.key, open, withheld) ? [] : [item];
    const children = item.children.filter((c) => !pageWithheld(c.key, open, withheld));
    if (children.length === item.children.length) return [item];
    const [only] = children;
    if (!only) return [];
    // A page that is «قريبًا» for the client stays a link in its group, which says so.
    if (children.length > 1 || !pageOpen(only.key, open)) return [{ ...item, children }];
    return [{ key: item.key, label: only.label, icon: item.icon, href: only.href }];
  });
}

/** A link's page or a page under it (a meeting under «الاجتماعات»). */
export const onPath = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** The rail item a path belongs to (its own page or one of its links). */
export function railCurrent(item: RailItem, path: string) {
  if (path === item.href) return true;
  if (item.href !== "/portal" && path.startsWith(`${item.href}/`)) return true;
  return (item.children ?? []).some((c) => onPath(path, c.href));
}

/* -------------------------------------- view as client / local preview */

const DELIVERY_PATHS: Record<string, string> = {
  ads: "/portal/deliverables",
  content: "/portal/deliverables/content",
  library: "/portal/deliverables/library",
  ops: "/portal/deliverables/operations",
};

/** A portal path as the director's "view as client" (or the preview) addresses it: `${base}?tab=…`. */
export function previewHref(base: string, href: string) {
  if (href !== "/portal" && !href.startsWith("/portal/")) return href;
  if (href === "/portal") return base;
  const view = Object.entries(DELIVERY_PATHS).find(([, p]) => p === href)?.[0];
  if (view) return `${base}?tab=deliverables&view=${view}`;
  const other = href.match(/^\/portal\/deliverables\?d=(.+)$/)?.[1];
  if (other) return `${base}?tab=deliverables&view=${other}`;
  return `${base}?tab=${href.slice("/portal/".length)}`;
}

/** The portal path a preview tab stands for (what the client's address would be). */
export function previewPath(tab: string, deliveryView?: string) {
  if (tab === "dashboard") return "/portal";
  if (tab === "deliverables") return DELIVERY_PATHS[deliveryView ?? "ads"] ?? "/portal/deliverables";
  return `/portal/${tab}`;
}
