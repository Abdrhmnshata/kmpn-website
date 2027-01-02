/**
 * Success stories made with partners, shown on /partners.
 *
 * To add one: append an entry. To take one off: delete its entry, nothing else
 * depends on it. The page lays them out, and hides the whole section while the
 * list is empty.
 *
 * Before an entry goes in: the client and the partner have both agreed to the
 * text, and every number is one we can show. This repository is public, so a
 * story that isn't agreed yet stays out of it, also on a branch.
 */
export type PartnerStory = {
  slug: string;
  /** Slug in PARTNER_LIST: gives the name and the logo. */
  partner: string;
  client: string;
  title: string;
  /** The situation in one or two sentences. */
  summary: string;
  image: { src: string; alt: string; fit?: "contain"; bg?: string };
  /** Who did what. */
  ours: string[];
  theirs: string[];
  /** Numbers, up to three. Leave empty when there are no results yet. */
  facts: { value: string; label: string }[];
  /** Where the project stands, in a few words. Leave it out when there is nothing to say. */
  status?: string;
  /** The full case study, when there is one. */
  href?: string;
};

export const PARTNER_STORIES: PartnerStory[] = [
  {
    slug: "tawheed-odoo",
    partner: "2b-business-solutions",
    client: "التوحيد والنور",
    title: "نقل التوحيد والنور إلى نظام Odoo",
    summary:
      "نقلنا التوحيد والنور مع شريكنا 2B من نظام ERP القديم إلى Odoo. تم التنفيذ بشكل منظم، وحققنا استقراراً قوياً في التشغيل.",
    image: { src: "/partners/stories/tawheed.webp", alt: "شعار التوحيد والنور الجديد على جدار" },
    ours: ["الهوية الجديدة", "متجر Shopify", "الحملات الإعلانية"],
    theirs: ["نظام Odoo للمخزون والمبيعات والمحاسبة", "ربط Odoo بمتجر Shopify"],
    facts: [],
    status: "2023 – 2026",
    href: "/success-stories/tawheed",
  },
  {
    slug: "tawheed-app",
    partner: "splendapp",
    client: "التوحيد والنور",
    title: "تطبيق التوحيد والنور على الموبايل",
    summary:
      "أطلقنا تطبيق التوحيد والنور مع شريكنا SplendApp على Google Play وApp Store، مربوطاً بمتجر Shopify.",
    image: { src: "/partners/stories/tawheed-app.webp", alt: "تطبيق التوحيد والنور على الموبايل، صفحة الأقسام" },
    ours: ["متجر Shopify"],
    theirs: ["تطبيق الموبايل", "النشر على Google Play وApp Store"],
    facts: [],
  },
  {
    slug: "melura",
    partner: "optimizers",
    client: "MELURA",
    title: "هوية كاملة لعلامة عسل جديدة",
    summary: "علامة عسل جديدة في مصر، عملنا على استراتيجيتها وهويتها البصرية بالشراكة مع Optimizers.",
    image: { src: "/portfolio/studio/melura.webp", alt: "شعار MELURA", fit: "contain", bg: "#f5eee3" },
    ours: ["استراتيجية العلامة", "تصميم الشعار", "الهوية البصرية"],
    theirs: ["شريكنا في هذا المشروع"],
    facts: [],
    status: "2026",
  },
  {
    slug: "cig-arba7",
    partner: "arba7",
    client: "مجموعة القاهرة للعوازل (CIG)",
    title: "علامة تجارية جديدة، ونظام مبيعات ومحاسبة",
    summary:
      "بنينا لمجموعة القاهرة للعوازل (CIG) علامة تجارية جديدة، ونظام مبيعات بمراحل واضحة، ومحتوى سوشيال وتصوير. وشريكنا أرباح أسس نظام المحاسبة ومتابعة الأرقام والحسابات.",
    image: { src: "/portfolio/studio/cig.webp", alt: "شعار مجموعة القاهرة للعوازل" },
    ours: ["العلامة التجارية الجديدة", "نظام المبيعات ومراحله", "محتوى السوشيال والتصوير"],
    theirs: ["نظام المحاسبة", "متابعة الأرقام والحسابات"],
    facts: [],
  },
];

/** What a partner gets, apart from the project itself. */
export const PARTNER_GAINS = [
  { title: "فريق يُكمل خدمتك", text: "هوية ومتجر وحملات من فريق واحد، فيحصل عميلك على منظومة كاملة دون أن تبنيها أنت." },
  { title: "اتفاق مكتوب", text: "الأدوار وصيغة الشراكة ومقابلها واضحة كتابةً قبل أول مشروع." },
  { title: "قصة نجاح باسمك", text: "ننشر المشروع المشترك هنا، ونوضّح دورك فيه بالاسم والشعار." },
];

export const PARTNER_FAQ = [
  {
    q: "ما الفرق بين شراكة الإحالة وشراكة الحلول؟",
    a: "في الإحالة تعرّفنا بعميل يحتاج متجرًا أو حملات، ونتولى التنفيذ كاملًا. وفي الحلول تنفّذ أنت جزءًا من مشروع نعمل عليه معًا، مثل نظام الإدارة أو تطبيق الموبايل.",
  },
  {
    q: "كيف يُحدَّد المقابل؟",
    a: "نتّفق عليه معك حسب نوع الشراكة وحجم المشروع، ونكتبه قبل أن نبدأ.",
  },
  {
    q: "من يتواصل مع العميل أثناء المشروع؟",
    a: "نحدّد ذلك معك في بداية كل مشروع، ويعرف العميل من المسؤول عن كل جزء.",
  },
  {
    q: "متى تُنشر قصة النجاح؟",
    a: "بعد موافقة العميل وموافقتك على النص والأرقام.",
  },
];
