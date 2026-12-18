/**
 * "أعمالنا": the work of Kampaign's three verticals. `portfolio.json` and the
 * images in `public/portfolio/` are written by `scripts/sync-portfolio.mjs`
 * from the Notion databases under "Kampaign Portfolio". Edit the work in
 * Notion, not here; this file only maps Notion's values to Arabic labels.
 * The stores are the exception: their list is the one on
 * commerce.kmpn.agency/portfolio, kept by hand, and the sync leaves it alone.
 */
import data from "./portfolio.json";

export type Img = {
  src: string;
  width: number;
  height: number;
  /** Background colour at the image's corner; null when it is transparent. */
  color?: string | null;
  /** For transparent images: whether what is drawn is light or dark. */
  ink?: "light" | "dark";
};

export type StudioProject = {
  id: string;
  slug: string;
  name: string;
  /** Notion "Type" values, in English as stored there. */
  services: string[];
  year: string | null;
  country: string | null;
  /** Notion "Company Status": how the client's business is doing now. */
  companyStatus: string | null;
  behance: string | null;
  brandBook: string | null;
  cover: Img | null;
  concept: Img | null;
};

export type Store = {
  id: string;
  slug: string;
  name: string;
  url: string | null;
  year: string | null;
  country: string | null;
  migratedFrom: string | null;
  /** "inactive": closed, or no longer on Shopify. Its card has no link. */
  status: "active" | "inactive";
  /** A key of `SECTORS`: the store's tab in the filter. */
  sector: SectorKey;
  /** What it sells, in Arabic. */
  industry: string;
  image: Img | null;
  logo: Img | null;
};

/** The filter's industry tabs, in the order they show. */
export const SECTORS = {
  food: "أغذية ومشروبات",
  scent: "عطور وبخور",
  beauty: "عناية وتجميل",
  fashion: "أزياء وإكسسوارات",
  tech: "إلكترونيات",
  home: "المنزل والأثاث",
  special: "قطاعات متخصصة",
} as const;
export type SectorKey = keyof typeof SECTORS;

export type DigitalCase = {
  id: string;
  slug: string;
  brand: string;
  /** Notion "Brand AR" / "Monthly record AR" / "Performance AR": what the site shows. */
  brandAr?: string | null;
  monthlyAr?: string | null;
  performanceAr?: string | null;
  /** The Notion page's cover, when the team sets one. */
  cover?: Img | null;
  solution: string | null;
  services: string[];
  industries: string[];
  country: string | null;
  performance: string | null;
  monthly: string | null;
  roi: string | null;
  store: string | null;
  priority: number | null;
  logo: Img | null;
};

export const STUDIO = data.studio as StudioProject[];
export const COMMERCE = data.commerce as Store[];
export const DIGITAL = data.digital as DigitalCase[];

/**
 * Every store delivered so far, including the few that have no card. Same
 * figure as the "+N متجر" on commerce.kmpn.agency: raise both together.
 */
export const STORES_DELIVERED = 37;
export const STORES_ACTIVE = COMMERCE.filter((s) => s.status === "active").length;
/** Share of active stores, rounded to the nearest 5%. */
export const STORES_ACTIVE_SHARE = Math.round((STORES_ACTIVE / STORES_DELIVERED) * 20) * 5;

/* ---------------------------------------------------------- verticals ---- */

export type VerticalKey = "studio" | "commerce" | "digital";

export const VERTICALS: {
  key: VerticalKey;
  name: string;
  href: string;
  tagline: string;
  unit: string;
  /** Works listed on the vertical's page. */
  count: number;
  /** Works delivered, when more than the page lists. */
  delivered?: number;
}[] = [
  {
    key: "studio",
    name: "كامبين استوديو",
    href: "/portfolio/studio",
    tagline: "هويات بصرية واستراتيجيات علامات تجارية تُعرَف من أول نظرة.",
    unit: "هوية",
    count: STUDIO.length,
  },
  {
    key: "commerce",
    name: "كامبين كومرس",
    href: "/portfolio/commerce",
    tagline: "متاجر شوبيفاي أطلقناها من الصفر، أو نقلناها من منصات أخرى.",
    unit: "متجر",
    count: COMMERCE.length,
    delivered: STORES_DELIVERED,
  },
  {
    key: "digital",
    name: "كامبين ديجيتال",
    href: "/portfolio/digital",
    tagline: "تحول رقمي كامل من الهوية إلى المتجر إلى الإعلانات، بنتائج تُقاس.",
    unit: "علامة",
    count: DIGITAL.length,
  },
];

export const vertical = (key: VerticalKey) => VERTICALS.find((v) => v.key === key)!;

/* ------------------------------------------------------------- labels ---- */

/** `null` hides an option on the site. */
const STUDIO_SERVICES: Record<string, string | null> = {
  "Logo Design": "تصميم الشعار",
  "Brand Strategy": "استراتيجية العلامة التجارية",
  "Re-branding": "إعادة بناء الهوية",
  Branding: "الهوية البصرية",
  Webdesign: "تصميم المواقع",
  "Company profle": "بروفايل الشركة",
  Brochure: "البروشورات",
  "Graphic design": "التصميم الجرافيكي",
  "App Design": "تصميم التطبيقات",
  "UI Design": "تصميم الواجهات",
  "UX Design": "تجربة المستخدم",
  Development: "البرمجة",
  Shopify: "متجر شوبيفاي",
  Billboards: "اللوحات الإعلانية",
  dribbble: null,
};

const DIGITAL_SERVICES: Record<string, string> = {
  "Brand Strategy": "استراتيجية العلامة",
  Shopify: "متجر شوبيفاي",
  "Performance Marketing": "التسويق بالأداء",
  "Copywrite Strategy": "استراتيجية المحتوى",
  "Social Content": "محتوى السوشيال",
  "Media production": "الإنتاج المرئي",
};

const SOLUTIONS: Record<string, string> = {
  "Digital transformation": "تحول رقمي",
  "Go to market": "دخول السوق",
  "New market launching": "إطلاق في سوق جديد",
  Rebranding: "إعادة بناء العلامة",
  "Growth Marketing": "تسويق النمو",
};

const INDUSTRIES: Record<string, string> = {
  Retail: "تجزئة",
  "Service Booking": "حجز خدمات",
  Hardware: "معدات",
  "Home Services": "خدمات منزلية",
  "Consumer Electronics": "إلكترونيات",
  Automotive: "سيارات",
  "Construction / Industrial": "بناء وصناعة",
  "Software / SaaS": "برمجيات",
  "Information Technology": "تقنية معلومات",
  "Jewelry & Fashion Accessories": "مجوهرات وإكسسوارات",
  "Food & Beverage": "أغذية ومشروبات",
  Education: "تعليم",
};

const MIGRATIONS: Record<string, string> = {
  WooCommerce: "منقول من WooCommerce",
  Salla: "منقول من سلة",
  Zid: "منقول من زد",
  Instagram: "من إنستجرام إلى متجر",
  Migration: "متجر منقول",
};

const COUNTRIES: Record<string, string> = {
  "Saudi Arabia": "السعودية",
  KSA: "السعودية",
  Egypt: "مصر",
  "United Arab Emirates": "الإمارات",
  UAE: "الإمارات",
  Kuwait: "الكويت",
  Qatar: "قطر",
  Oman: "عُمان",
  Bahrain: "البحرين",
  Jordan: "الأردن",
  "United States": "الولايات المتحدة",
};

const label = (map: Record<string, string | null>, s: string) => (s in map ? map[s] : s);
const labels = (map: Record<string, string | null>, list: string[]) =>
  list.map((s) => label(map, s)).filter((l): l is string => Boolean(l));

/** Notion "Company Status" → label and dot colour on the site. */
const COMPANY_STATUS: Record<string, { label: string; tone: "live" | "soon" | "off" }> = {
  "Active & Running": { label: "تعمل الآن", tone: "live" },
  "In preperation": { label: "قيد الإطلاق", tone: "soon" },
  "Not started": { label: "لم تُطلق بعد", tone: "soon" },
  Closed: { label: "توقفت", tone: "off" },
};

export const companyStatus = (s: string | null) => (s ? COMPANY_STATUS[s] ?? null : null);

export const studioServiceLabel = (s: string) => label(STUDIO_SERVICES, s);
export const studioServiceLabels = (p: StudioProject) => labels(STUDIO_SERVICES, p.services);
export const digitalServiceLabels = (c: DigitalCase) => labels(DIGITAL_SERVICES, c.services);
export const industryLabels = (c: DigitalCase) => labels(INDUSTRIES, c.industries);
export const solutionLabel = (s: string | null) => (s ? SOLUTIONS[s] ?? s : null);
export const migrationLabel = (s: string | null) => (s ? MIGRATIONS[s] ?? s : null);
export const countryLabel = (c: string | null) => (c ? COUNTRIES[c] ?? c : null);

/** The filter's country tabs, in the order they show: the Gulf first. */
const COUNTRY_ORDER = ["السعودية", "الإمارات", "الكويت", "قطر", "البحرين", "عُمان", "الأردن", "مصر"];

/** "متجر واحد"، "متجران"، "9 متاجر"، "32 متجرًا". */
export const storesLabel = (n: number) =>
  n === 1 ? "متجر واحد" : n === 2 ? "متجران" : n <= 10 ? `${n} متاجر` : `${n} متجرًا`;

const tab = (key: string, name: string, stores: Store[]) => ({
  key,
  label: name,
  total: storesLabel(stores.length),
});

export const sectorTabs = () =>
  (Object.keys(SECTORS) as SectorKey[])
    .map((k) => ({ k, stores: COMMERCE.filter((s) => s.sector === k) }))
    .filter(({ stores }) => stores.length)
    .map(({ k, stores }) => tab(k, SECTORS[k], stores));

export const countryTabs = () => {
  const rank = (c: string) => (COUNTRY_ORDER.includes(c) ? COUNTRY_ORDER.indexOf(c) : COUNTRY_ORDER.length);
  const found = new Set(COMMERCE.map((s) => countryLabel(s.country)).filter((c): c is string => Boolean(c)));
  return [...found]
    .sort((a, b) => rank(a) - rank(b))
    .map((c) => tab(c, c, COMMERCE.filter((s) => countryLabel(s.country) === c)));
};

/** Hosts shown on store cards: "https://www.store.com/" → "store.com". */
/** The case's store link, only when Notion holds a real address (not "New website" or "-"). */
export const caseStore = (c: DigitalCase) => {
  if (!c.store) return null;
  try {
    const host = new URL(c.store).hostname;
    return host.includes(".") ? c.store : null;
  } catch {
    return null;
  }
};

export const displayHost = (url: string) =>
  url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

/** Background for a logo: its own corner colour, else one its ink shows on. */
export const logoBackground = (img: Img) =>
  img.color ?? (img.ink === "light" ? "#1A1917" : "#F4F1EA");

/** Digital cases that have a full case-study page on this site. */
const CASE_PAGES: Record<string, string> = {
  "tawheed-wel-nour": "/success-stories/tawheed",
  "surveying-experts": "/success-stories/surveying-experts",
};
export const casePage = (c: DigitalCase) => CASE_PAGES[c.slug] ?? null;

/** A case in Arabic, falling back to Notion's English where no Arabic is set yet. */
export const caseName = (c: DigitalCase) => c.brandAr || c.brand;
export const caseMonthly = (c: DigitalCase) => c.monthlyAr || c.monthly;
export const casePerformance = (c: DigitalCase) => c.performanceAr || c.performance;

/**
 * The same brands' covers in their success stories (قصص النجاح,
 * lib/stories.ts and public/assets/).
 */
const STORY_COVERS: Record<string, string> = {
  "tawheed-wel-nour": "/assets/tawheed-wall-sign.jpg",
  rugmorph: "/assets/slots/story-cover-s3.webp",
  "surveying-experts": "/assets/slots/story-cover-s2.webp",
  "smart-laptop": "/assets/slots/story-cover-smartlaptop.webp",
  "oq-originals": "/assets/slots/story-cover-oq.webp",
  xzone: "/assets/slots/story-cover-xzone.webp",
  halley: "/assets/slots/story-cover-halley.webp",
  "cairo-insulation": "/assets/slots/story-cover-cairoinsulation.webp",
};

const sameBrand = (a: string, b: string) => {
  const x = a.toLowerCase().replace(/[^a-z0-9]/g, "");
  const y = b.toLowerCase().replace(/[^a-z0-9]/g, "");
  return Boolean(x && y) && (x.startsWith(y) || y.startsWith(x));
};

/**
 * The cover a case card shows: the project's own cover wherever the site has
 * one (its Notion page, its success story, its Studio identity or its
 * Commerce store), else null and the card shows the brand's logo.
 */
export function caseCover(c: DigitalCase): { src: string; width?: number; height?: number } | null {
  if (c.cover) return c.cover;
  if (STORY_COVERS[c.slug]) return { src: STORY_COVERS[c.slug] };
  const studio = STUDIO.find((p) => p.cover && sameBrand(p.name, c.brand));
  if (studio?.cover) return studio.cover;
  const store = COMMERCE.find((s) => s.image && sameBrand(s.name, c.brand));
  return store?.image ?? null;
}

/* ------------------------------------------------------------ filters ---- */

/**
 * Filter chips: values that narrow the list. One on every item, or on only
 * one, would not, so it gets no chip; and a single chip is not worth showing.
 * Most common first.
 */
export function chipValues<T>(items: T[], valuesOf: (item: T) => string[]): string[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const v of new Set(valuesOf(item))) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const chips = [...counts]
    .filter(([, n]) => n >= 2 && n < items.length)
    .sort((a, b) => b[1] - a[1])
    .map(([v]) => v);
  return chips.length >= 2 ? chips : [];
}

/* ------------------------------------------------------------- studio ---- */

export const getStudioProject = (slug: string) => STUDIO.find((p) => p.slug === slug);

/** The next `n` studio projects after `slug`, wrapping around. */
export function otherStudioProjects(slug: string, n = 3): StudioProject[] {
  const i = STUDIO.findIndex((p) => p.slug === slug);
  return [...STUDIO.slice(i + 1), ...STUDIO.slice(0, Math.max(i, 0))].slice(0, n);
}
