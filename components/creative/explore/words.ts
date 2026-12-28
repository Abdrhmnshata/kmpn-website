import {
  METRICS,
  isTag,
  type Badge,
  type Filter,
  type Group,
  type Metric,
  type Op,
  type Picked,
  type Preset,
  type ReportId,
  type Row,
  type Score,
  type Shift,
  type SortKey,
  type Stage,
} from "@/lib/creative/explore";
import type { Format } from "@/lib/creative/types";
import { VERDICT, fmt, fmtDay, moneyUnit, type Verdict } from "@/lib/creative/verdict";
import { FORMAT } from "../Details";

/** The words of the ready-made reports (their rules are in lib/creative/explore.ts). */

export const SECTIONS: Record<Preset["section"], string> = { reports: "تقارير جاهزة", compare: "مقارنات", trends: "مع الوقت" };

/** `en`: its name in the creative report it comes from, which the team knows it by. */
export const REPORT: Record<ReportId, { icon: string; label: string; en: string; about: string }> = {
  "top-creatives": { icon: "🏆", label: "أحسن الكرييتيفز", en: "Top creatives", about: "كل كرييتيف بيتحسب مرة واحدة، بكل نسخه وأماكن ظهوره." },
  "all-active": { icon: "🟢", label: "الإعلانات النشطة", en: "All active ads", about: "اللي شغّال دلوقتي، وعمل إيه في المدة دي. الأرقام من الإعلانات النشطة بس." },
  "new-launches": { icon: "🆕", label: "اللي نزل جديد", en: "New launches", about: "الكرييتيفز الجديدة أسبوع بأسبوع، ومين فيها وصل الهدف." },
  "top-hooks": { icon: "🎣", label: "أحسن هوكس", en: "Top hooks", about: "أنهي بداية بتكسب أول 3 ثواني. جرّبها على فيديوهات تانية." },
  "top-clicks": { icon: "👆", label: "الأعلى في النقر", en: "Top clicks", about: "مين بيجيب زيارات أكتر، والزيارات دي بتشتري ولا لأ." },
  "top-copy": { icon: "✍️", label: "أحسن نصوص", en: "Top copy", about: "كل نص بنتايج كل الكرييتيفز اللي اشتغل معاها." },
  "landing-pages": { icon: "🛬", label: "صفحات الهبوط", en: "Landing pages", about: "كل صفحة بنتايج كل الكرييتيفز اللي بتودّي عليها." },
  "video-analysis": { icon: "🎬", label: "تحليل الفيديوهات", en: "Video analysis", about: "درجة كل فيديو في الهوك والمشاهدة والنقر." },
  "static-analysis": { icon: "🖼️", label: "تحليل التصميمات", en: "Static analysis", about: "التصميمات الثابتة في النقر والطلبات." },
  "ad-type": { icon: "🧩", label: "نوع الإعلان", en: "Ad type", about: "الفيديو والتصميم والكتالوج جنب بعض." },
  "video-length": { icon: "⏱️", label: "طول الفيديو", en: "Video length", about: "الطول بيفرق في النتيجة قد إيه." },
  angles: { icon: "🎯", label: "الزوايا والتاجات", en: "Angles and tags", about: "التاجات من أسماء الإعلانات. غيّر «جمّع بـ» عشان تقارن المنتجات أو الشكل." },
  period: { icon: "🗓️", label: "مدة قصاد مدة", en: "Period over period", about: "المدة دي قصاد اللي قبلها، لكل كرييتيف." },
  leaderboard: { icon: "🥇", label: "الترتيب", en: "Leaderboard", about: "الكرييتيفز بالإنفاق، ومين طلع ومين نزل عن المدة اللي قبلها." },
};

export const METRIC: Record<Metric, string> = {
  spend: "الإنفاق",
  value: "المبيعات",
  purchases: "الطلبات",
  roas: "العائد",
  cpa: "تكلفة الطلب",
  aov: "متوسط الطلب",
  impressions: "مرات الظهور",
  cpm: "تكلفة ألف ظهور",
  clicks: "النقرات",
  ctr: "نسبة النقر",
  cpc: "تكلفة النقرة",
  lpv: "فتحوا الصفحة",
  lpvRate: "النقرة بقت زيارة",
  atc: "ضافوا للسلة",
  atcCost: "تكلفة الإضافة للسلة",
  checkout: "بدأوا الدفع",
  clickToOrder: "النقرة بقت طلب",
  cartToOrder: "السلة بقت طلب",
  hook: "جذب أول 3 ثواني",
  hold: "تكملة المشاهدة",
  finish: "شافوه لآخره",
  spendShare: "حصته من الإنفاق",
  valueShare: "حصته من المبيعات",
  hookScore: "درجة الهوك",
  watchScore: "درجة المشاهدة",
  clickScore: "درجة النقر",
  sellScore: "درجة البيع",
};
export const SCORE: Record<Score, string> = { hook: "الهوك", watch: "المشاهدة", click: "النقر", sell: "البيع" };

export const GROUP: Record<Group, string> = {
  creative: "الكرييتيف",
  ad: "الإعلان",
  body: "نص الإعلان",
  headline: "العنوان",
  landing: "صفحة الهبوط",
  format: "النوع",
  length: "طول الفيديو",
  status: "الحالة",
  product: "المنتج",
  angle: "الزاوية",
  visual: "الشكل",
};
export const FIELD: Record<Picked, string> = { format: GROUP.format, status: GROUP.status, verdict: "القرار", product: GROUP.product, angle: GROUP.angle, visual: GROUP.visual };

const STATUS: Record<string, string> = {
  ACTIVE: "نشط",
  PAUSED: "واقف",
  ADSET_PAUSED: "المجموعة واقفة",
  CAMPAIGN_PAUSED: "الحملة واقفة",
  ARCHIVED: "مؤرشف",
  DELETED: "ممسوح",
  DISAPPROVED: "مرفوض",
  PENDING_REVIEW: "في المراجعة",
  IN_PROCESS: "بيتجهّز",
  WITH_ISSUES: "فيه مشكلة",
};
const LENGTH: Record<string, string> = { "0-15": "أقل من 15 ثانية", "15-30": "من 15 لـ 30 ثانية", "30-60": "من 30 لـ 60 ثانية", "60+": "دقيقة أو أكتر", unknown: "الطول مش معروف", none: "مش فيديو" };
const NONE: Partial<Record<Group, string>> = { body: "من غير نص", headline: "من غير عنوان", landing: "من غير صفحة معروفة", status: "مش ظاهر على ميتا" };

/** A field's value, or a row's name when rows are made of that field. */
export function sayValue(field: Group | Picked, v: string): string {
  if (field === "format") return FORMAT[v as Format] ?? v;
  if (field === "length") return LENGTH[v] ?? v;
  if (field === "status" && v) return STATUS[v] ?? v;
  if (field === "verdict") return v ? VERDICT[v as Verdict].label : "من غير قرار";
  return v || (isTag(field) ? "من غير تاج" : (NONE[field] ?? "من غير اسم"));
}
export const nameOf = (r: Row, by: Group) => sayValue(by, r.name);

/** A metric's value with no unit; the unit is on its label. */
export function show(m: Metric, v: number | null): string {
  if (v === null) return "—";
  switch (METRICS[m].kind) {
    case "money":
      return v < 100 && v % 1 ? v.toFixed(2) : fmt.int(v);
    case "int":
      return fmt.int(v);
    case "roas":
      return fmt.roas(v);
    case "pct":
      return fmt.pct(v);
    case "score":
      return String(Math.round(v));
  }
}
export const unitOf = (m: Metric, currency: string) => (METRICS[m].kind === "money" ? moneyUnit(currency) : "");

/** The end of an order, as the menu says it. */
export function saySort(key: SortKey, up: boolean): string {
  if (key === "launched") return up ? "الأقدم" : "الأحدث";
  if (key === "name") return "الاسم";
  return `${METRIC[key]}: ${up ? "الأقل" : "الأعلى"} الأول`;
}

export const OP: Record<Op, string> = { ">": "أكتر من", "<": "أقل من", "≥": "من أول", "≤": "لحد" };
export function sayFilter(f: Filter, currency: string): string {
  switch (f.on) {
    case "pick":
      return `${FIELD[f.field]}${f.not ? " مش" : ":"} ${sayValue(f.field, f.value)}`;
    case "name":
      return `الاسم فيه «${f.value}»`;
    case "launch":
      return `${f.op === "from" ? "بدأ من" : "بدأ قبل"} ${fmtDay(f.value)}`;
    case "live":
      return "النشط بس";
    case "metric":
      return `${METRIC[f.metric]} ${OP[f.op]} ${show(f.metric, f.value)} ${unitOf(f.metric, currency)}`.trim();
  }
}

export const BADGE: Record<Badge, string> = {
  claims: "⚠️ راجع النص",
  winner: "🏆 كسبان",
  new: "🆕 جديد",
  up: "📈 بيزيد",
  down: "📉 بيقل",
  hook: "🎣 هوك قوي",
  watch: "👀 مشاهدة قوية",
  click: "👆 نقر قوي",
  sell: "💸 بيع قوي",
};
export const STAGE: Record<Stage, string> = { launched: "نزلت", reached: "صرفت كفاية", won: "وصلت الهدف" };
export const SHIFT: Record<Shift, string> = { up: "إنفاقها زاد", down: "إنفاقها قل", launched: "نزلت في المدة", paused: "وقفت" };

/** "إعلان واحد"، "إعلانين"، "3 إعلانات"، "12 إعلان". */
const count = (n: number, one: string, two: string, few: string) => (n === 1 ? `${one} واحد` : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${one}`);
export const ads = (n: number) => count(n, "إعلان", "إعلانين", "إعلانات");
export const creatives = (n: number) => count(n, "كرييتيف", "2 كرييتيف", "كرييتيفز");
