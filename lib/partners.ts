import { CDN } from "./content";

/**
 * Partners shown on /partners and /partners/<slug>.
 *
 * Source: the "Partners" tables in Notion (internal commissions and contract
 * status are deliberately NOT copied here — this data is public). Platform
 * partners (`group: "platform"`) reuse the logos already on the home page;
 * the rest show a lettered tile until a real logo is added to `logo`.
 *
 * To add a partner: append an entry; the index and the partner page follow.
 */

export type Partner = {
  slug: string;
  name: string;
  group: "platform" | "solution";
  /** Short label under the name, Arabic. */
  vertical: string;
  /** Partnership tier, only where the platform gives one. */
  tier?: string;
  /** Logo image URL; without it the page draws a lettered tile. */
  logo?: string;
  /** Official site, shown as an outbound link. */
  site?: string;
  /** One-paragraph intro to the partnership. */
  intro: string;
  /** What the partnership gives clients. */
  offers: string[];
  /** A real piece of work done together, from Notion. */
  caseStudy?: string;
};

const raw = (file: string) => CDN + encodeURIComponent(file);

export const PARTNER_GROUPS: { id: Partner["group"]; title: string; lead: string }[] = [
  {
    id: "platform",
    title: "منصات نبني عليها",
    lead: "المنصات التي نبني عليها متاجر عملائنا وحملاتهم، وفيها اعتماد رسمي.",
  },
  {
    id: "solution",
    title: "شركاء حلول",
    lead: "شركات متخصصة نضمّ خبرتها لمشاريعنا حين يحتاج العميل ما هو أبعد من المتجر والإعلان.",
  },
];

export const PARTNER_LIST: Partner[] = [
  {
    slug: "shopify",
    name: "Shopify",
    group: "platform",
    vertical: "منصة التجارة الإلكترونية",
    tier: "Select Partner",
    logo: raw("3b25776d-f286-4bb7-b501-71afc67553bb.shopify.svg"),
    site: "https://www.shopify.com/",
    intro:
      "Shopify هي المنصة التي نبني عليها أغلب متاجر عملائنا. اعتمادنا كشريك يعني أننا نعمل على المنصة بشكل يومي، ونعرف حدودها وإمكاناتها.",
    offers: [
      "تأسيس المتجر وتصميم الثيم وتطويره بما يناسب هوية العلامة.",
      "نقل المتاجر من منصات أخرى دون فقدان الطلبات أو ترتيب البحث.",
      "تخصيص المتجر بالبيانات المخصصة (Metafields / Metaobjects) والتطبيقات والإضافات.",
      "ربط المتجر بالشحن والدفع وأنظمة الشركة الداخلية.",
    ],
  },
  {
    slug: "meta",
    name: "Meta",
    group: "platform",
    vertical: "إعلانات فيسبوك وإنستغرام وواتساب",
    tier: "Expert",
    logo: raw("4cf60e78-99a0-40bb-995a-89ce230e8481.Meta_Platforms_Inc._logo.svg"),
    site: "https://www.facebook.com/business",
    intro:
      "ننفّذ ونُدير حملات Meta لعملائنا كجزء من منظومة النمو، وليس كحملات منفصلة عن المتجر والمحتوى.",
    offers: [
      "إدارة الحملات الإعلانية على فيسبوك وإنستغرام بميزانيات مدروسة.",
      "إعداد وتوثيق Business Manager والبيكسل وتتبع الأحداث بشكل صحيح.",
      "ربط واتساب للأعمال بالمتجر والحملات.",
      "تقارير أداء واضحة تربط الإنفاق بالمبيعات الفعلية.",
    ],
  },
  {
    slug: "google-ads",
    name: "Google Ads",
    group: "platform",
    vertical: "إعلانات البحث والتسوق",
    tier: "Partner",
    logo: raw("0a4fcd3c-a934-4ad1-8d37-b938165753ab.Google_Ads_logo.svg"),
    site: "https://ads.google.com/",
    intro:
      "نصل بعملائنا لمن يبحث عنهم فعلًا، عبر حملات البحث والتسوق التي تُبنى على بيانات المتجر وتُقاس بالمبيعات.",
    offers: [
      "حملات البحث وحملات Shopping وPerformance Max.",
      "تجهيز خلاصة المنتجات (Merchant Center) وتحسين جودتها.",
      "إعداد التتبع عبر GA4 وGoogle Tag Manager.",
      "تحسين مستمر لتكلفة الاكتساب وعائد الإنفاق.",
    ],
  },
  {
    slug: "salla",
    name: "Salla",
    group: "platform",
    vertical: "منصة المتاجر السعودية والخليجية",
    tier: "Partner",
    logo: raw("b1243934-e4f3-4fd3-9569-14981eeef24e.Salla2-01.svg"),
    site: "https://salla.sa/",
    intro:
      "لعملائنا في السعودية والخليج، نبني ونُدير متاجر على سلة بنفس معايير الجودة التي نعمل بها على Shopify.",
    offers: [
      "إنشاء متاجر سلة وتصميم ثيمات مخصصة.",
      "تحسين تجربة الشراء وسرعة المتجر.",
      "تشغيل الحملات الإعلانية وربطها بالمتجر.",
    ],
  },
  {
    slug: "splendapp",
    name: "SplendApp",
    group: "solution",
    vertical: "تطبيقات الموبايل لمتاجر Shopify",
    intro:
      "SplendApp تحوّل متجر Shopify إلى تطبيق موبايل على أندرويد وآبل، فيصبح لدى العميل قناة بيع مباشرة على هاتف عملائه.",
    offers: [
      "تطبيق موبايل مرتبط بمتجر Shopify ومنتجاته وطلباته.",
      "نشر التطبيق على Google Play وApp Store.",
      "إشعارات وتجربة شراء أسرع من المتصفح.",
    ],
    caseStudy: "تطبيق التوحيد والنور الحالي على جوجل بلاي وآبل ستور.",
  },
  {
    slug: "2b-business-solutions",
    name: "2B Business Solutions",
    group: "solution",
    vertical: "شريك Odoo لأنظمة إدارة الأعمال",
    intro:
      "2B شريك معتمد لنظام Odoo. نستعين بهم حين يحتاج العميل نظام إدارة متكامل يتصل بمتجره الإلكتروني.",
    offers: [
      "تطبيق Odoo للمخزون والمبيعات والمحاسبة وإدارة الفروع.",
      "التكامل بين Odoo ومتجر Shopify.",
      "تدريب فرق العمل على النظام.",
    ],
    caseStudy: "تطبيق نظام Odoo في فروع التوحيد والنور والتكامل مع Shopify.",
  },
  {
    slug: "edara-erp",
    name: "Edara ERP",
    group: "solution",
    vertical: "نظام إدارة موارد المؤسسات",
    intro:
      "Edara نظام ERP نعتمد عليه في مشاريع التحول الرقمي للشركات التي تدير عملياتها بأدوات تقليدية.",
    offers: [
      "استبدال الأنظمة التقليدية بنظام إدارة موحّد.",
      "ربط العمليات الداخلية بقنوات البيع الإلكترونية.",
    ],
    caseStudy:
      "تحول رقمي كامل للتوحيد والنور، وتحويل النظام الداخلي التقليدي لشركة كواي إلى نظام إدارة.",
  },
  {
    slug: "megman-studio",
    name: "Megman Studio",
    group: "solution",
    vertical: "حلول Meta للأعمال",
    intro:
      "Megman Studio متخصصة في حلول Meta للأعمال وربط واتساب بأنظمة الشركات، ونستعين بها في الجوانب التقنية لحسابات Meta.",
    offers: [
      "توثيق حساب Business Manager.",
      "ربط واتساب للأعمال بنظام الشركة الداخلي.",
    ],
    caseStudy: "توثيق Business Manager وعمل تكامل مع واتساب من خلال نظام الشركة الداخلي.",
  },
  {
    slug: "hired-hr",
    name: "Hired HR",
    group: "solution",
    vertical: "التوظيف وخدمات الموارد البشرية",
    intro:
      "النمو يحتاج فريقًا مناسبًا. Hired HR تساعد عملاءنا في التوظيف وبناء منظومة الموارد البشرية.",
    offers: [
      "التوظيف واختيار الكفاءات.",
      "هيكلة الموارد البشرية والسياسات الداخلية.",
    ],
    caseStudy: "إعادة تأسيس وهيكلة منظومة الموارد البشرية في التوحيد والنور.",
  },
  {
    slug: "optimizers",
    name: "Optimizers",
    group: "solution",
    vertical: "تحسين معدل التحويل (CRO)",
    intro:
      "Optimizers متخصصة في تحسين معدل التحويل واستراتيجية العلامات التجارية، ونشترك معها في المشاريع التي تحتاج رؤية أعمق للتحويل.",
    offers: [
      "تحليل رحلة العميل وتحسين صفحات المتجر.",
      "تطوير استراتيجية العلامة التجارية.",
    ],
    caseStudy: "مشروع تطوير استراتيجية علامة تجارية كاملة.",
  },
  {
    slug: "arba7",
    name: "Arba7",
    group: "solution",
    vertical: "التحول الرقمي",
    intro:
      "Arba7 شريك في مشاريع التحول الرقمي الكاملة، نعمل معه جنبًا إلى جنب لنقل الأعمال من التشغيل التقليدي إلى منظومة رقمية.",
    offers: ["مشاريع تحول رقمي شاملة تغطي المتجر والتشغيل والتسويق."],
    caseStudy: "مشروع تحول رقمي كامل لمشروعين.",
  },
  {
    slug: "gameball",
    name: "Gameball",
    group: "solution",
    vertical: "برامج الولاء والمكافآت",
    intro:
      "Gameball منصة لبرامج الولاء، تساعد المتاجر على رفع تكرار الشراء وربط العملاء بالعلامة.",
    offers: [
      "برامج نقاط ومكافآت مرتبطة بالمتجر.",
      "زيادة تكرار الشراء والاحتفاظ بالعملاء.",
    ],
  },
];

export function getPartner(slug: string) {
  return PARTNER_LIST.find((p) => p.slug === slug);
}

export function otherPartners(slug: string, count = 3) {
  const me = getPartner(slug);
  const rest = PARTNER_LIST.filter((p) => p.slug !== slug);
  // Same group first, so a platform page suggests platforms.
  rest.sort((a, b) => Number(b.group === me?.group) - Number(a.group === me?.group));
  return rest.slice(0, count);
}
