import { CDN } from "./content";

/**
 * Partners shown on /partners (logo wall) and the partnership program copy.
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
    title: "المنصات",
    lead: "المنصات التي نبني عليها متاجر عملائنا.",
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
      "كامبين شريك موثّق ومعتمد من Shopify بتصنيف Select Partner، وهي المنصة التي نبني عليها أغلب متاجر عملائنا ونعمل عليها بشكل يومي.",
    offers: [
      "تأسيس المتجر وتصميم الثيم وتطويره بما يناسب هوية العلامة.",
      "نقل المتاجر من منصات أخرى دون فقدان الطلبات أو ترتيب البحث.",
      "تخصيص المتجر بالبيانات المخصصة (Metafields / Metaobjects) والتطبيقات والإضافات.",
      "ربط المتجر بالشحن والدفع وأنظمة الشركة الداخلية.",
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
    logo: "/partners/splendapp.png",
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
    logo: "/partners/2b.png",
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
    logo: "/partners/edara.png",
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
    slug: "hired-hr",
    name: "Hired HR",
    logo: "/partners/hired.png",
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
    logo: "/partners/optimizers.webp",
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
    logo: "/partners/arba7.png",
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
    logo: "/partners/gameball.png",
    group: "solution",
    vertical: "برامج الولاء والمكافآت",
    intro:
      "Gameball منصة لبرامج الولاء، تساعد المتاجر على رفع تكرار الشراء وربط العملاء بالعلامة.",
    offers: [
      "برامج نقاط ومكافآت مرتبطة بالمتجر.",
      "زيادة تكرار الشراء والاحتفاظ بالعملاء.",
    ],
  },
  {
    slug: "yozo",
    name: "Yozo",
    logo: "/partners/yozo.png",
    group: "solution",
    vertical: "التسويق عبر واتساب والبريد بالذكاء الاصطناعي",
    site: "https://yozo.ai/",
    intro:
      "Yozo وكيل ذكاء اصطناعي للمتاجر الإلكترونية، يجمع حملات التسويق ومحادثات العملاء في مكان واحد: يكتب صاحب المتجر ما يريده ويوافق عليه، ثم يتولى Yozo الإرسال.",
    offers: [
      "حملات عبر واتساب والبريد والرسائل القصيرة وإشعارات المتصفح.",
      "رسائل تلقائية للترحيب والسلات المتروكة وتأكيد الطلبات.",
      "مساعد ذكي يردّ على أسئلة العملاء في المتجر وواتساب وإنستجرام وماسنجر.",
      "جمع تقييمات العملاء بعد الطلب وعرضها في صفحات المنتجات.",
    ],
  },
];

/** Partnership types offered in the application form. */
export const PROGRAM_TRACKS = [
  {
    value: "referral",
    label: "شراكة إحالة",
    text: "تُحيل إلينا عملاءك الذين يحتاجون متجرًا أو حملات، ونتولى التنفيذ كاملًا باتفاق مكتوب وواضح.",
  },
  {
    value: "buyer",
    label: "ميديا باير",
    text: "تُدير إعلانات عميلك ونبني نحن متجره. الإعلانات تبقى معك، ولك عمولة على كل عميل يتعاقد.",
  },
  {
    value: "solution",
    label: "شراكة حلول",
    text: "تُكمل بخدمتك مشاريعنا حين يحتاجها العميل، فنقدّم له منظومة واحدة متكاملة.",
  },
] as const;

export const PROGRAM_STEPS = [
  { title: "أرسل طلبك", text: "عرّفنا بشركتك والخدمات التي تقدّمها." },
  { title: "نراجع الطلب", text: "نتأكد من توافق عملك مع قيمنا ومعايير الجودة لدينا." },
  { title: "نبدأ العمل", text: "نتّفق على صيغة الشراكة، ونبدأ أول مشروع مشترك." },
];

/** KMPN's top services as listed in Shopify's partner directory. */
export const SHOPIFY_SERVICES = [
  "تخصيص واجهة المتجر والثيم",
  "التوسّع الدولي والأسواق",
  "تأسيس متجر جديد",
  "البيع المباشر ونقاط البيع (POS)",
  "إدارة المنتجات والبيانات المخصصة",
  "النقل من منصة أخرى",
];
