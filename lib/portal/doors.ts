/**
 * «الأبواب»: what someone with a new account asks to be, before the portal
 * opens for them. The request sits in the account's app_metadata, which only
 * the server can write (lib/supabase/admin.ts). It opens nothing: linking the
 * account, or putting it on the team, is what does, and the person clears the
 * request on their way in.
 */

export const ROLES = ["client", "partner", "buyer", "project", "team"] as const;
export type Role = (typeof ROLES)[number];

export type DoorRequest = {
  role: Role;
  /** The company or the shop; the department for the team; empty for a media buyer. */
  company: string;
  /** Who they deal with at KMPN, when they said. */
  contact: string;
  /** For a new project, and a media buyer's WhatsApp. */
  phone: string;
  needs: Need[];
  more: string;
  /** A media buyer: where they work, and a page that shows it. */
  work: Work | null;
  link: string;
  /** ISO. */
  at: string;
  status: "sent" | "declined";
  /** What the director asked them to change. */
  reason: string;
};

export const REQUEST_FLAG = "kmpn_request";

/** They travel in the session's cookie, so they stay short. */
export const REQUEST_MAX = { company: 120, contact: 80, phone: 40, more: 400, link: 300, reason: 300 };

export const NEEDS = ["build", "launch", "grow"] as const;
export type Need = (typeof NEEDS)[number];

export const WORKS = ["freelance", "brand", "agency"] as const;
export type Work = (typeof WORKS)[number];
export const WORK: Record<Work, string> = { freelance: "فريلانسر", brand: "داخل براند", agency: "في أجنسي" };

/** As the person reads it. */
export const NEED: Record<Need, { verb: string; what: string; unit: string; logo: string }> = {
  build: { verb: "نَبني", what: "هوية وعلامة تجارية", unit: "كامبين استوديو", logo: "studio" },
  launch: { verb: "نُطلق", what: "متجر إلكتروني", unit: "كامبين كومرس", logo: "commerce" },
  grow: { verb: "نُنمّي", what: "تسويق وإعلانات", unit: "كامبين بيرفورمانس", logo: "performance" },
};

export const DOOR: Record<Role, { title: string; about: string }> = {
  client: { title: "عميل", about: "أتابع مشاريعي وتسليماتي" },
  partner: { title: "شريك", about: "أتابع عملائي وترشيحاتي" },
  buyer: { title: "ميديا باير", about: "أرشّح عملائي وأتابع عمولتي" },
  project: { title: "مشروع جديد", about: "لست عميلًا بعد" },
  team: { title: "فريق كامبين", about: "حسابات الموظفين" },
};

/** The same in a word, for the director. */
export const askLabel = (request: DoorRequest) => (request.role === "team" ? "موظف" : DOOR[request.role].title);

const isRole = (v: unknown): v is Role => ROLES.includes(v as Role);
export const isWork = (v: unknown): v is Work => WORKS.includes(v as Work);
export const isNeed = (v: unknown): v is Need => NEEDS.includes(v as Need);

/** The request in an account's app_metadata; null when there is none. */
export function requestIn(app: Record<string, unknown> | undefined | null): DoorRequest | null {
  const raw = app?.[REQUEST_FLAG] as Record<string, unknown> | null | undefined;
  if (!raw || typeof raw !== "object" || !isRole(raw.role)) return null;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    role: raw.role,
    company: str(raw.company),
    contact: str(raw.contact),
    phone: str(raw.phone),
    needs: Array.isArray(raw.needs) ? raw.needs.filter(isNeed) : [],
    more: str(raw.more),
    work: isWork(raw.work) ? raw.work : null,
    link: str(raw.link),
    at: str(raw.at),
    status: raw.status === "declined" ? "declined" : "sent",
    reason: str(raw.reason),
  };
}

/** The same name, whatever the letters' forms and the spaces. */
export const plainName = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ");
