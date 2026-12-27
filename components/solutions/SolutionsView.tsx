import Link from "next/link";
import { Header } from "@/components/Header";
import { PageHead } from "@/components/portal/Bits";
import type { Registry } from "@/lib/solutions/registry";
import { SolutionsBoard, type Sharing } from "./SolutionsBoard";
import "./solutions.css";

/** «حلول كامبين»: the tools that open inside the portal, then everything KMPN built, from Notion. */

/** `inside`: a page under this one, so the local preview opens its own copy. */
type Tool = { href: string; name: string; what: string; tag: string; main?: boolean; inside?: boolean };

const TOOLS: Tool[] = [
  {
    href: "/creative-reporting",
    name: "Creative reporting",
    what: "أداء كل فيديو وتصميم في إعلانات ميتا، ومين يزيد ميزانيته ومين يقف. الأرقام بتيجي من ميتا على طول كل يوم.",
    tag: "الأداء والمحتوى",
    main: true,
    inside: true,
  },
  {
    href: "/fawry",
    name: "أكواد فوري",
    what: "رصيد الحساب الإعلاني يكفي كام ساعة، والأكواد المطلوبة الأسبوع ده.",
    tag: "الميديا باينج وإدارة العملاء",
    inside: true,
  },
  { href: "/team", name: "بوابات العملاء", what: "بوابة كل عميل زي ما هو شايفها، وسجل دخول العملاء.", tag: "إدارة العملاء" },
  { href: "/team/hr", name: "الموارد البشرية", what: "الإجازات والطلبات والحضور والمرتبات.", tag: "الفريق كله" },
];

export function SolutionsView({
  registry,
  base,
  sharing,
  banner,
}: {
  registry: Registry;
  /** Where this page is: /team/solutions, or the local preview. */
  base: string;
  /** The director only: who each solution is shared with, and changing it. */
  sharing?: Sharing;
  banner?: React.ReactNode;
}) {
  return (
    <div className="page">
      <Header ctaHref="/contact" />
      <main className="container sl">
        {banner}
        <PageHead title="حلول كامبين" lead="الأدوات اللي بنيناها بنفسنا عشان نشتغل بيها. الصفحة دي للفريق بس." />

        <section className="sl-tools" aria-label="أدوات جوه البورتال">
          {TOOLS.map((t) => (
            <Link
              key={t.href}
              href={t.inside ? base + t.href : t.href}
              prefetch={false}
              className={t.main ? "sl-tool sl-tool-main" : "card sl-tool"}
            >
              <span className="sl-tool-tag">{t.tag}</span>
              <h2>{t.name}</h2>
              <p>{t.what}</p>
              <span className="sl-tool-go">افتح ←</span>
            </Link>
          ))}
        </section>

        <section className="sl-all" aria-labelledby="sl-all-title">
          <h2 id="sl-all-title" className="sl-h2">
            كل اللي بنيناه
          </h2>
          {registry.problem === "setup" ? (
            <div className="p-banner">
              <strong>القايمة محتاجة ربط بنوشن مرة واحدة.</strong> افتح «KMPN Tech Solutions» في نوشن ← ••• ← Connections ← ضيف{" "}
              <bdi>KMPN Portal</bdi>. بعدها كل الحلول هتظهر هنا لوحدها.
            </div>
          ) : registry.problem === "unread" ? (
            <p role="alert" className="p-notice p-notice-err">
              ماقدرناش نقرا الحلول من نوشن دلوقتي. حدّث الصفحة بعد دقيقة.
            </p>
          ) : (
            <SolutionsBoard solutions={registry.solutions} sharing={sharing} />
          )}
        </section>
      </main>
    </div>
  );
}
