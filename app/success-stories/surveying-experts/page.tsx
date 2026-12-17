import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { BOOKING_URL } from "@/lib/content";
import { Gallery, type Shot } from "./Gallery";
import "./story.css";

/**
 * The Surveying Experts case study.
 *
 * Ratios only. The client's real amounts must never reach this file, the
 * images or a comment: the page and this repository are both public.
 */

const TITLE = "خبراء المساحة · دراسة حالة · كامبين";
const DESCRIPTION =
  "مبيعات شهرية أكبر 7 أضعاف في أول 6 شهور: محتوى وإعلانات ومتجر وهوية لشركة أجهزة مساحة في السعودية.";
const OG = "/assets/surveying/og.jpg";
const A = "/assets/surveying";
/** The trailing mark keeps the plus on the right side of the name inside Arabic. */
const R8 = "R8+\u200e";
const STORE_URL = "https://store.surveyingexperts-sa.com/";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/success-stories/surveying-experts",
    images: [{ url: OG, width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG],
  },
};

/* ------------------------------------------------------------- content */

const FACTS: [string, string][] = [
  ["المجال", "بيع وصيانة أجهزة المساحة"],
  ["السوق", "السعودية"],
  ["العملاء", "شركات وأفراد"],
  ["بداية الشغل", "فبراير 2025"],
];

const SERVICES = [
  "استراتيجية العلامة",
  "محتوى وسوشيال",
  "إعلانات Google وMeta",
  "صفحات هبوط",
  "متجر Shopify",
  "هوية ومطبوعات",
  "جناح معرض",
];

const COLORS: [string, string][] = [
  ["كحلي", "#355061"],
  ["أصفر", "#F7BA3B"],
  ["ثلجي", "#E7EEF6"],
  ["بني الخدمات", "#593528"],
];

/** Bar lengths are shares of the longest bar in the same card. */
const RESULTS: {
  value: string;
  title: string;
  text: string;
  bars: { label: string; value: string; share: number; after?: boolean }[];
}[] = [
  {
    value: "7x",
    title: "متوسط المبيعات الشهرية",
    text: "لو الشهر قبل ما نبدأ كان 100، بقى متوسط الشهر أكتر من 700.",
    bars: [
      { label: "قبل", value: "100", share: 100 / 7.37 },
      { label: "بعد", value: "+700", share: 100, after: true },
    ],
  },
  {
    value: "4.6%",
    title: "نصيب الإعلانات من المبيعات",
    text: "كان 19%. المبيعات كبرت أسرع بكتير من الصرف على الإعلانات.",
    bars: [
      { label: "قبل", value: "19%", share: 100 },
      { label: "بعد", value: "4.6%", share: (4.6 / 19) * 100, after: true },
    ],
  },
  {
    value: "4x",
    title: "المبيعات قصاد كل ريال إعلانات",
    text: "نفس الريال اللي بيتصرف على الإعلان بقى قصاده مبيعات أكتر 4 مرات.",
    bars: [
      { label: "قبل", value: "1x", share: (4.6 / 19) * 100 },
      { label: "بعد", value: "4x", share: 100, after: true },
    ],
  },
];

const METHOD: [string, string][] = [
  [
    "المبيعات",
    "متوسط المبيعات الشهرية في أول 6 شهور، مقسوم على متوسطها الشهري قبل بداية الشغل.",
  ],
  ["نصيب الإعلانات", "الصرف على الإعلانات، مقسوم على المبيعات في نفس الفترة."],
  ["المبيعات قصاد كل ريال", "نسبة 19% مقسومة على نسبة 4.6%."],
  ["الأرقام المحجوبة", "بنعرض النسب بس. المبالغ الفعلية تخص العميل، ومش موجودة في الصفحة."],
];

const SHIFT: [string, string, string][] = [
  [
    "الموقع",
    "العميل يتفرج على الجهاز، والشراء مايكملش أونلاين.",
    "متجر بالعربي والإنجليزي، من اختيار الجهاز لحد الدفع.",
  ],
  [
    "الإعلانات",
    "صرف شهري صعب نربطه بالبيع.",
    "حملات بأكتر من زاوية، وصفحات هبوط معمولة للعرض نفسه.",
  ],
  [
    "المحتوى",
    "منشورات متفرقة من غير خطة ثابتة.",
    "استراتيجية وتقويم، ومحتوى يشرح الجهاز واستخدامه.",
  ],
  [
    "العلامة",
    "الأجهزة والخدمات تحت اسم واحد.",
    "علامة للأجهزة، وعلامة مستقلة اسمها «خدمات المساحة».",
  ],
  ["المطبوعات", "كل ورقة بشكل.", "هوية واحدة، من عرض السعر لحد جناح المعرض."],
];

const TIMELINE: [string, string][] = [
  ["فبراير 2025", "بداية الشغل مع الشركة"],
  ["مارس 2025", "صفحة الهبوط وجناح المعرض وعروض الأسعار"],
  ["مارس لمايو 2025", "بناء متجر Shopify ونقل الموقع عليه"],
  ["مايو 2025", "إطلاق علامة «خدمات المساحة»"],
  ["سبتمبر 2025", "حملة الإكسسوارات وحملة اليوم الوطني"],
];

const SHOTS: Shot[] = [
  { src: `${A}/ad-warranty.webp`, w: 900, h: 900, caption: "حملة الضمان الذهبي" },
  { src: `${A}/post-r8.webp`, w: 900, h: 1010, caption: `كاروسيل يشرح جهاز ${R8}` },
  { src: `${A}/post-sm101.webp`, w: 900, h: 938, caption: "إنفوجراف توتال ستيشن SM101" },
  { src: `${A}/video-dammam.webp`, w: 1280, h: 720, caption: "غلاف فيديو فرع الدمام" },
  { src: `${A}/ad-store.webp`, w: 900, h: 938, caption: "إعلان المتجر" },
  { src: `${A}/ad-accessories.webp`, w: 900, h: 900, caption: "حملة الإكسسوارات" },
  { src: `${A}/post-calibration.webp`, w: 900, h: 1010, caption: "بوست عن شهادة المعايرة" },
  { src: `${A}/reel-scanner.webp`, w: 800, h: 1026, caption: "غلاف ريل الليزر سكانر" },
  { src: `${A}/post-ertk25.webp`, w: 900, h: 900, caption: "إنفوجراف جهاز eRTK25" },
  { src: `${A}/profile.webp`, w: 900, h: 900, caption: "غلاف ملف الشركة" },
  { src: `${A}/certificate.webp`, w: 900, h: 900, caption: "شهادة المعايرة" },
];

const MORE: { href: string; cover: string; name: string; text: string }[] = [
  {
    href: "/success-stories/tawheed",
    cover: "/assets/tawheed-wall-sign.jpg",
    name: "التوحيد والنور",
    text: "من محلات عريقة لعلامة تجارية واضحة أونلاين",
  },
  {
    href: "/success-stories/gilnarosa",
    cover: "/assets/gilnarosa/cover.webp",
    name: "جيلناروزا",
    text: "من 56 صفحة متفرقة لنظام واحد من 72 صفحة",
  },
];

/* -------------------------------------------------------------- pieces */

function Img({
  src,
  alt,
  w,
  h,
  className,
  eager,
}: {
  src: string;
  alt: string;
  w: number;
  h: number;
  className?: string;
  eager?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={w}
      height={h}
      className={className}
      loading={eager ? "eager" : "lazy"}
    />
  );
}

/** One closed height line around a centre, smoothed through its midpoints. */
function contour(cx: number, cy: number, k: number) {
  const n = 30;
  const pts = Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const r =
      (46 + k * 48) *
      (1 + 0.16 * Math.sin(2 * t + k * 0.25) + 0.08 * Math.sin(3 * t - k * 0.4 + cx));
    return [cx + r * 1.35 * Math.cos(t), cy + r * Math.sin(t)];
  });
  const mid = (a: number[], b: number[]) =>
    `${((a[0] + b[0]) / 2).toFixed(0)} ${((a[1] + b[1]) / 2).toFixed(0)}`;
  const curves = pts.map(
    (p, i) => `Q${p[0].toFixed(0)} ${p[1].toFixed(0)} ${mid(p, pts[(i + 1) % n])}`,
  );
  return `M${mid(pts[n - 1], pts[0])}${curves.join("")}Z`;
}

/** Height lines behind the cover, as on a survey map. */
function Contours() {
  const rings = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <svg
      className="sx-contours"
      viewBox="0 0 1200 520"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {rings.map((k) => (
        <path key={`a${k}`} d={contour(120, 420, k)} />
      ))}
      {rings.map((k) => (
        <path key={`b${k}`} d={contour(1080, 90, k)} />
      ))}
    </svg>
  );
}

function Check() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Lock() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

const TRACKS: { title: string; text: string[]; items: string[]; media: React.ReactNode }[] = [
  {
    title: "المحتوى والسوشيال ميديا",
    text: [
      "المسّاح مش بيدوّر على كلام إعلاني. بيدوّر على إجابة: الجهاز ده هينفع في مشروعي؟",
      "عشان كده بنينا المحتوى على الشرح: مواصفات كل جهاز، وبيستخدم فين، وإيه اللي يخليك تطمن للصيانة والمعايرة.",
    ],
    items: [
      "استراتيجية سوشيال ميديا وتقويم محتوى",
      "كاروسيل وإنفوجراف يشرحوا الأجهزة",
      "ريلز وفيديوهات للأجهزة والفروع",
    ],
    media: (
      <div className="sx-duo">
        <figure>
          <video
            src={`${A}/branches.mp4`}
            poster={`${A}/branches-poster.webp`}
            width={800}
            height={826}
            controls
            muted
            playsInline
            preload="none"
            aria-label="فيديو قصير لخريطة فروع خبراء المساحة"
          />
          <figcaption>فيديو فروع الشركة على الخريطة</figcaption>
        </figure>
        <figure>
          <Img
            src={`${A}/post-cors.webp`}
            alt="بوست يشرح دور محطة CORS في المشاريع الكبيرة"
            w={900}
            h={1010}
          />
          <figcaption>بوست يشرح دور محطة CORS</figcaption>
        </figure>
      </div>
    ),
  },
  {
    title: "الإعلانات وصفحات الهبوط",
    text: [
      "اشتغلنا بأكتر من زاوية، وكل إعلان بيقول حاجة واحدة: الضمان، أو الإكسسوارات، أو تجربة الجهاز قبل الشراء.",
      "ولعرض تجربة الجهاز عملنا صفحة هبوط لوحدها: فيها السبب اللي يخلي العميل يكمّل، وفورم حجز سهل على الموبايل والكمبيوتر.",
    ],
    items: [
      "إعلانات Google",
      "إعلانات Instagram وFacebook",
      "صفحة هبوط لحجز تجربة الجهاز في موقع العميل",
    ],
    media: (
      <figure>
        <div className="sx-devices">
          <Img
            className="desk"
            src={`${A}/landing.webp`}
            alt="تصميم صفحة الهبوط على الكمبيوتر"
            w={1200}
            h={825}
          />
          <Img
            className="phone"
            src={`${A}/landing-mobile.webp`}
            alt="تصميم صفحة الهبوط على الموبايل"
            w={640}
            h={1325}
          />
        </div>
        <figcaption>صفحة حجز تجربة الجهاز، على الكمبيوتر والموبايل</figcaption>
      </figure>
    ),
  },
  {
    title: "متجر Shopify",
    text: [
      "نقلنا الموقع من WooCommerce لمتجر Shopify كامل.",
      "العميل يختار الجهاز، ويقرا مواصفاته، ويشوف الإكسسوارات، ويكمّل الدفع من نفس المكان.",
    ],
    items: [
      "متجر بالعربي والإنجليزي",
      "صفحات منتجات مخصصة للأجهزة",
      "بانرات للمواسم والعروض",
    ],
    media: (
      <div className="sx-stack">
        <figure>
          <Img
            src="/portfolio/commerce/surveying-experts.webp"
            alt="الصفحة الرئيسية لمتجر خبراء المساحة"
            w={1200}
            h={717}
          />
          <figcaption>الصفحة الرئيسية للمتجر</figcaption>
        </figure>
        <figure>
          <Img
            src={`${A}/banner-national-day.webp`}
            alt="بانر المتجر لليوم الوطني السعودي: عزّنا برؤيتنا"
            w={1500}
            h={660}
          />
          <figcaption>بانر المتجر لليوم الوطني السعودي</figcaption>
        </figure>
      </div>
    ),
  },
  {
    title: "علامة «خدمات المساحة»",
    text: [
      "بيع الجهاز حاجة، وتنفيذ أعمال المساحة لمشروع حاجة تانية. العميل مختلف، والسؤال اللي في دماغه مختلف.",
      "فبنينا للخدمات علامة لوحدها، باستراتيجية وشعار وألوان خاصة بيها، وأعلنّا عنها في مايو 2025.",
    ],
    items: [
      "استراتيجية العلامة",
      "الشعار والألوان",
      "خدمات واضحة: مسح جوي بالدرون، ومسح ثلاثي الأبعاد، ومسح بحري",
    ],
    media: (
      <figure>
        <Img
          src="/portfolio/studio/surveying-services.webp"
          alt="شعار علامة خدمات المساحة"
          w={1500}
          h={900}
        />
        <figcaption>شعار «خدمات المساحة»</figcaption>
      </figure>
    ),
  },
  {
    title: "المطبوعات والمعرض",
    text: [
      "في سوق الأجهزة، الورق جزء من البيع. عرض السعر بيوصل للعميل قبل ما يقرر، وشهادة المعايرة بتفضل معاه بعد ما يشتري.",
      "فجمعنا كل المطبوعات على هوية واحدة، وبنفس الشكل صممنا جناح الشركة في المعرض.",
    ],
    items: [
      "ملف الشركة",
      "قوالب عروض أسعار للأجهزة",
      "شهادات الضمان والمعايرة",
      "جناح المعرض",
      "ورق المراسلات وتوقيع الإيميل",
    ],
    media: (
      <figure>
        <div className="sx-trio">
          <Img
            src={`${A}/booth-services.webp`}
            alt="لوحة الخدمات في جناح المعرض"
            w={600}
            h={1260}
          />
          <Img src={`${A}/profile-why.webp`} alt="صفحة من ملف الشركة" w={900} h={1273} />
          <Img
            src={`${A}/booth-agency.webp`}
            alt="لوحة الوكالات في جناح المعرض"
            w={600}
            h={1260}
          />
        </div>
        <figcaption>لوحتين من جناح المعرض، وفي النص صفحة من ملف الشركة</figcaption>
      </figure>
    ),
  },
];

/* ---------------------------------------------------------------- page */

export default function SurveyingExpertsStory() {
  return (
    <div className="page">
      <Header ctaHref="#contact" />

      <main id="top" className="sx">
        {/* ------------------------------------------------------- hero */}
        <div className="hero-zone" data-tone="sky">
          <div className="container">
            <nav aria-label="مسار الصفحة" className="sx-crumbs">
              <Link href="/success-stories">قصص النجاح</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">خبراء المساحة</span>
            </nav>

            <header className="sx-hero">
              <span className="sx-logo">
                <Img src={`${A}/logo.webp`} alt="شعار خبراء المساحة" w={320} h={430} eager />
              </span>
              <p className="sx-kind">دراسة حالة</p>
              <h1>خبراء المساحة</h1>
              <p className="sx-lead">
                مبيعات شهرية أكبر <strong>7 أضعاف</strong> في أول 6 شهور
              </p>
              <p className="sx-sector">أجهزة مساحة للشركات والأفراد في السعودية</p>
            </header>

            <div className="sx-cover">
              <Contours />
              <div className="sx-fan">
                <Img
                  src={`${A}/ad-accessories.webp`}
                  alt="إعلان حملة الإكسسوارات"
                  w={900}
                  h={900}
                  eager
                />
                <Img src={`${A}/post-r8.webp`} alt={`بوست يشرح جهاز ${R8}`} w={900} h={1010} eager />
                <Img
                  src={`${A}/post-ertk25.webp`}
                  alt="إنفوجراف جهاز eRTK25"
                  w={900}
                  h={900}
                  eager
                />
              </div>
            </div>
          </div>
        </div>

        <div className="container">
          {/* ---------------------------------------------------- about */}
          <section className="sx-sec sx-about">
            <div>
              <h2>عن المشروع</h2>
              <div className="sx-prose">
                <p>
                  خبراء المساحة شركة سعودية بتبيع أجهزة المساحة وتصينها: أجهزة GNSS، وتوتال ستيشن،
                  وماسحات ليزر ثلاثية الأبعاد، والإكسسوارات اللي المسّاح بيحتاجها في الموقع. هي
                  الوكيل الحصري لأجهزة E-Survey في المملكة، وعندها فروع في الرياض وجدة والدمام وتبوك
                  وأبها.
                </p>
                <p>
                  السوق ده له طبيعة خاصة. الجهاز سعره كبير، وعليه أسئلة فنية كتير، والعميل بيقارن
                  ويسأل قبل ما يدفع. الإعلان لوحده مايكفيش: اللي يدوس عليه لازم يلاقي صفحة تشرح،
                  ومتجر يكمّل البيع، وورق رسمي يطمّنه.
                </p>
                <p>
                  بدأنا في فبراير 2025، واشتغلنا على المحتوى والإعلانات والمتجر والهوية مع بعض، لأن
                  كل جزء فيهم بيخدم اللي بعده. في أول 6 شهور وصل متوسط المبيعات الشهرية لـ 7 أضعاف،
                  ونزل نصيب الإعلانات من 19% لـ 4.6% من المبيعات.
                </p>
              </div>
            </div>

            <aside className="sx-side" aria-label="بيانات المشروع">
              <div>
                <h3>بيانات المشروع</h3>
                <dl className="sx-facts">
                  {FACTS.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div>
                <h3>اللي قدّمناه</h3>
                <ul className="sx-tags">
                  {SERVICES.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>ألوان الهوية</h3>
                <ul className="sx-colors">
                  {COLORS.map(([name, hex]) => (
                    <li key={hex}>
                      <span style={{ background: hex }} />
                      <b>{name}</b>
                      <small dir="ltr">{hex}</small>
                    </li>
                  ))}
                </ul>
              </div>
              <a
                href={STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline"
                style={{ height: 46, fontSize: 15 }}
              >
                زيارة المتجر
              </a>
            </aside>
          </section>

          {/* -------------------------------------------------- results */}
          <section id="results" className="sx-results">
            <h2>النتيجة في أول 6 شهور</h2>
            <div className="sx-stats">
              {RESULTS.map((r) => (
                <div key={r.title}>
                  <div className="num sx-big" dir="ltr">
                    {r.value}
                  </div>
                  <h3>{r.title}</h3>
                  <p>{r.text}</p>
                  <div className="sx-bars">
                    {r.bars.map((b) => (
                      <div key={b.label}>
                        <span>{b.label}</span>
                        <span className="track" aria-hidden="true">
                          <i
                            className={b.after ? "after" : undefined}
                            style={{ width: `${b.share.toFixed(1)}%` }}
                          />
                        </span>
                        <span className="num" dir="ltr">
                          {b.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="sx-private">
              <Lock />
              <span>
                الأرقام الفعلية محجوبة حفاظًا على خصوصية العميل، وده نفس اللي هنعمله مع أرقامك.
              </span>
            </p>
            <details className="sx-method">
              <summary>حسبنا النسب دي إزاي؟</summary>
              <dl>
                {METHOD.map(([term, text]) => (
                  <div key={term}>
                    <dt>{term}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </section>

          {/* --------------------------------------------- before/after */}
          <section className="sx-sec">
            <div className="sx-head">
              <h2>إيه اللي اتغيّر</h2>
              <p>
                الشركة كانت قوية على الأرض من قبلنا. المطلوب إن اللي يشوفها أونلاين يلاقي نفس القوة.
              </p>
            </div>
            <table className="sx-shift">
              <thead>
                <tr>
                  <td />
                  <th scope="col">قبل</th>
                  <th scope="col">بعد</th>
                </tr>
              </thead>
              <tbody>
                {SHIFT.map(([what, before, after]) => (
                  <tr key={what}>
                    <th scope="row">{what}</th>
                    <td data-label="قبل">{before}</td>
                    <td data-label="بعد">{after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* --------------------------------------------------- tracks */}
          <section id="work" className="sx-tracks">
            <div className="sx-head">
              <h2>تفاصيل الشغل</h2>
            </div>
            {TRACKS.map((t) => (
              <article key={t.title}>
                <div className="sx-track-text">
                  <h3>{t.title}</h3>
                  {t.text.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                  <ul>
                    {t.items.map((item) => (
                      <li key={item}>
                        <Check />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="sx-media">{t.media}</div>
              </article>
            ))}
          </section>

          {/* ------------------------------------------------- timeline */}
          <section className="sx-sec">
            <div className="sx-head">
              <h2>المشروع بالتواريخ</h2>
            </div>
            <ol className="sx-time">
              {TIMELINE.map(([when, what]) => (
                <li key={when}>
                  <b>{when}</b>
                  <span>{what}</span>
                </li>
              ))}
            </ol>
          </section>

          {/* -------------------------------------------------- gallery */}
          <section className="sx-sec sx-gallery">
            <Gallery shots={SHOTS} />
            <p className="sx-rights">
              الاسم والشعار والتصميمات ملك شركة خبراء المساحة، ومعروضة هنا كنموذج من شغل كامبين.
            </p>
          </section>

          {/* -------------------------------------------------- contact */}
          <section id="contact" className="sx-cta">
            <h2>بتبيع أجهزة أو خدمات متخصصة؟</h2>
            <p>احجز جلسة استكشافية مجانية. هنراجع موقعك وإعلاناتك، ونقولك نبدأ منين وليه.</p>
            <div>
              <a href={BOOKING_URL} target="_blank" rel="noopener noreferrer" className="go">
                احجز جلسة مجانية
              </a>
              <Link href="/portfolio" className="see">
                شوف باقي الشغل
              </Link>
            </div>
          </section>

          {/* --------------------------------------------- more stories */}
          <section className="sx-sec">
            <div className="sx-head">
              <h2>قصص نجاح تانية</h2>
            </div>
            <div className="sx-more">
              {MORE.map((m) => (
                <Link key={m.href} href={m.href}>
                  <Img src={m.cover} alt="" w={1200} h={750} />
                  <b>{m.name}</b>
                  <span>{m.text}</span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
