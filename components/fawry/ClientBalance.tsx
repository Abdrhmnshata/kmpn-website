import { Suspense } from "react";
import { Status } from "@/components/portal/Bits";
import { isLow, loadMoney, type FawryAccount } from "@/lib/fawry/data";
import "@/components/creative/creative.css";
import "./fawry.css";

const nf = (v: number) => v.toLocaleString("en-US");

async function Money({ account }: { account: FawryAccount }) {
  const money = await loadMoney(account);
  if (money === null) return <p className="p-meta">غير متاح الآن. حدّث الصفحة بعد قليل.</p>;
  if (money === "card") return <p className="p-meta">غير متاح حاليًا من ميتا. تجده في صفحة الفوترة في Ads Manager.</p>;
  const { balance, due, left, counted } = money;
  const low = isLow(account, money);
  return (
    <>
      <strong className={low ? "is-bad" : undefined}>
        <span className="num">{nf(balance)}</span> <small>ج.م</small>
      </strong>
      {due ? (
        <p className="fw-owed">
          منها <span className="num">{nf(Math.min(due, balance))}</span> مستحقة لإعلانات نُشرت، ويتبقى <b className="num">{nf(left)}</b> ج.م
        </p>
      ) : null}
      {low && account.safe !== null ? <Status label={`أقل من الحد الآمن ${nf(account.safe)} ج.م`} tone="bad" /> : null}
      {counted ? <p className="p-meta">رقم تقريبي، محسوب من الشحنات والخصومات المسجلة على ميتا.</p> : null}
    </>
  );
}

/** What is left in the client's ad account on Meta, red under the limit KMPN set. Slower than the codes, so it comes after them. */
export function ClientBalance({ account }: { account: FawryAccount }) {
  return (
    <section className="cx fw" aria-labelledby="fw-money">
      <div className="card fw-money">
        <h2 id="fw-money">الرصيد المتاح على ميتا</h2>
        <Suspense fallback={<p className="p-meta">جارٍ قراءة الرصيد…</p>}>
          <Money account={account} />
        </Suspense>
      </div>
    </section>
  );
}
