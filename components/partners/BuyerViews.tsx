import Link from "next/link";
import { Empty, PageHead, Status } from "@/components/portal/Bits";
import { DUE_DAYS, PACKAGES, dueDate, type Rates } from "@/lib/partners/buyers";
import { PAYMENT_LABEL, PAYMENT_TONE, STAGE_LABEL, STAGE_TONE } from "@/lib/partners/labels";
import { commission, totals, type Deal, type Partner, type Stage } from "@/lib/partners/types";
import { formatDate, formatMoney } from "@/lib/portal/format";
import { Host, Money, Stat, type Href } from "./Views";

/** The pages of a media buyer: the clients they sent, and the commission on each. */

export const BUYER_TABS = ["overview", "opportunities", "commissions", "guide"] as const;
export type BuyerTab = (typeof BUYER_TABS)[number];
export const BUYER_TAB: Record<BuyerTab, string> = {
  overview: "الرئيسية",
  opportunities: "الفرص",
  commissions: "العمولات",
  guide: "الدليل",
};

const won = (d: Deal) => d.stage === "Closed Won";
const isOpen = (d: Deal) => !won(d) && d.stage !== "Not a Fit";

const Add = ({ href }: { href: Href }) => (
  <Link href={`${href({ tab: "opportunities" })}#add`} prefetch={false} className="btn-primary p-small-btn">
    أضف فرصة
  </Link>
);

export function BuyerOverview({ partner, href, add }: { partner: Partner; href: Href; add: boolean }) {
  const { deals } = partner;
  const lost = partner.unread?.includes("referrals") ?? false;
  return (
    <>
      <div className="pt-title pt-title-add">
        <PageHead title={`أهلًا، ${partner.name}`} lead="رشّح لنا عميلك، وتابع هنا أين وصل وكم عمولتك." />
        {add ? <Add href={href} /> : null}
      </div>
      <div className="pt-stats">
        <Stat label="فرص مفتوحة" value={lost ? "—" : deals.filter(isOpen).length} />
        <Stat label="اتفاقات تمت" value={lost ? "—" : deals.filter(won).length} />
        <Stat label="عمولة مستحقة" value={lost ? "—" : <Money>{totals(deals, "Due")}</Money>} dark />
        <Stat label="عمولة مدفوعة" value={lost ? "—" : <Money>{totals(deals, "Paid")}</Money>} />
      </div>
      {deals.length ? (
        <section className="card pt-panel">
          <div className="p-card-head">
            <h2>آخر الفرص</h2>
            <Link href={href({ tab: "opportunities" })} prefetch={false} className="p-link">
              كل الفرص ({deals.length})
            </Link>
          </div>
          <OpportunitiesTable deals={deals.slice(0, 5)} />
        </section>
      ) : lost ? null : (
        <Empty>لم تُضف فرصًا بعد. أضف أول عميل، وسيظهر هنا بحالته.</Empty>
      )}
    </>
  );
}

function OpportunitiesTable({ deals }: { deals: Deal[] }) {
  return (
    <table className="pt-table">
      <thead>
        <tr>
          <th>العميل</th>
          <th>ماذا يحتاج</th>
          <th>الباقة</th>
          <th>الحالة</th>
        </tr>
      </thead>
      <tbody>
        {deals.map((d) => (
          <tr key={d.id}>
            <td data-label="العميل">
              <strong>
                <bdi>{d.client}</bdi>
              </strong>
              {d.store ? (
                <small>
                  <Host url={d.store} />
                </small>
              ) : null}
            </td>
            <td data-label="ماذا يحتاج">{d.service || "—"}</td>
            <td data-label="الباقة">
              <div>
                {d.terms?.package ?? "—"}
                {d.terms?.package && !won(d) ? <small>متوقعة</small> : null}
              </div>
            </td>
            <td data-label="الحالة">
              <Status label={STAGE_LABEL[d.stage]} tone={STAGE_TONE[d.stage]} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Opportunities({ partner, children }: { partner: Partner; children?: React.ReactNode }) {
  return (
    <>
      <PageHead title="الفرص" lead="عرّف عميلك أننا سنتواصل معه، ثم أضفه هنا. يُسجَّل باسمك فور الإرسال." />
      {children ? (
        <section className="card pt-panel" id="add">
          <h2>أضف فرصة</h2>
          {children}
        </section>
      ) : null}
      {partner.deals.length ? (
        <section className="card pt-panel">
          <h2>فرصك</h2>
          <OpportunitiesTable deals={partner.deals} />
        </section>
      ) : partner.unread?.includes("referrals") ? null : (
        <Empty>لم تُضف فرصًا بعد.</Empty>
      )}
    </>
  );
}

/** The day it falls due, or what it waits for. */
function Due({ deal }: { deal: Deal }) {
  const { terms } = deal;
  const due = terms ? dueDate(terms) : null;
  if (due) return <>{formatDate(due)}</>;
  return <>{terms?.installments ? "بعد آخر قسط" : `بعد ${DUE_DAYS} يومًا من إطلاق المتجر`}</>;
}

export function Commissions({ partner }: { partner: Partner }) {
  const deals = partner.deals.filter(won);
  return (
    <>
      <PageHead title="العمولات" lead="عمولتك على كل عميل تعاقد معنا، وموعد استحقاقها." />
      <div className="pt-stats is-three">
        <Stat label="لم تُستحق بعد" value={<Money>{totals(deals, "Not due yet")}</Money>} />
        <Stat label="مستحقة" value={<Money>{totals(deals, "Due")}</Money>} dark />
        <Stat label="مدفوعة" value={<Money>{totals(deals, "Paid")}</Money>} />
      </div>
      {deals.length ? (
        <section className="card pt-panel">
          <table className="pt-table">
            <thead>
              <tr>
                <th>العميل</th>
                <th>الباقة</th>
                <th className="is-num">قيمة الباقة</th>
                <th className="is-num">النسبة</th>
                <th className="is-num">العمولة</th>
                <th>موعد الاستحقاق</th>
                <th>الدفع</th>
              </tr>
            </thead>
            <tbody>
              {deals.map((d) => (
                <tr key={d.id}>
                  <td data-label="العميل">
                    <strong>
                      <bdi>{d.client}</bdi>
                    </strong>
                  </td>
                  <td data-label="الباقة">{d.terms?.package ?? "—"}</td>
                  <td data-label="قيمة الباقة" className="is-num">
                    <Money>{formatMoney(d.value, d.currency)}</Money>
                  </td>
                  <td data-label="النسبة" className="is-num">
                    <Money>{d.rate === null ? "—" : `${d.rate}%`}</Money>
                  </td>
                  <td data-label="العمولة" className="is-num">
                    <strong>
                      <Money>{formatMoney(commission(d), d.currency)}</Money>
                    </strong>
                  </td>
                  <td data-label="موعد الاستحقاق">
                    <Due deal={d} />
                  </td>
                  <td data-label="الدفع">
                    <Status label={PAYMENT_LABEL[d.payment]} tone={PAYMENT_TONE[d.payment]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : partner.unread?.includes("referrals") ? null : (
        <Empty>لا توجد عمولات بعد. تظهر هنا بعد أن يتعاقد معنا أول عميل من عملائك.</Empty>
      )}
    </>
  );
}

const MEANS: [Stage, string][] = [
  ["Under Review", "وصلتنا الفرصة، ونراجع ما يحتاجه العميل."],
  ["Client Contacted", "كلّمنا العميل، ونفهم منه التفاصيل."],
  ["Meeting Scheduled", "العميل في مرحلة الاجتماع وعرض السعر."],
  ["Closed Won", "تعاقد العميل، وحُسبت عمولتك."],
  ["Not a Fit", "لن نكمل مع هذا العميل."],
];

/** How it works, in short. The rates show once they are set (lib/partners/rates.ts). */
export function Guide({ rates }: { rates?: Rates }) {
  const rated = PACKAGES.filter((p) => rates?.[p] != null);
  return (
    <>
      <PageHead title="الدليل" lead="الإعلانات تبقى معك، ونحن نبني المتجر أو نطوّره." />
      <section className="card pt-panel">
        <h2>كيف تضيف فرصة؟</h2>
        <ol className="pt-steps">
          <li>خذ موافقة عميلك على أن نتواصل معه.</li>
          <li>من «الفرص» اكتب بياناته، وما يحتاجه، والباقة الأقرب له.</li>
          <li>نتواصل معه، وتتابع أنت حالته من صفحتك.</li>
        </ol>
      </section>
      <section className="card pt-panel">
        <h2>ماذا تعني كل حالة؟</h2>
        <dl className="pt-facts pt-means">
          {MEANS.map(([stage, text]) => (
            <div key={stage}>
              <dt>
                <Status label={STAGE_LABEL[stage]} tone={STAGE_TONE[stage]} />
              </dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="card pt-panel">
        <h2>عمولتك</h2>
        {rated.length ? (
          <dl className="pt-facts">
            {rated.map((p) => (
              <div key={p}>
                <dt>باقة {p}</dt>
                <dd>
                  <Money>{`${rates?.[p]}%`}</Money>
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        <ul className="pt-steps">
          <li>تُحسب على سعر الباقة التي تعاقد عليها العميل، دون الإضافات.</li>
          <li>العميل الذي دفع كاملًا: تُستحق بعد {DUE_DAYS} يومًا من إطلاق متجره.</li>
          <li>العميل الذي يدفع بالتقسيط: تُستحق بعد أن يدفع آخر قسط.</li>
        </ul>
      </section>
    </>
  );
}
