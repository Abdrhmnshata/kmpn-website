import { Suspense } from "react";
import { problemText } from "@/components/creative/problems";
import { isLow, loadBalance, type Codes, type FawryAccount } from "@/lib/fawry/data";
import { FawryBoard, type FawryActions } from "./FawryBoard";
import { CountedBalance, SafeBalance, type SetAmount } from "./SafeBalance";
import "@/components/creative/creative.css";

/** The money left on Meta, to know when a new code is needed. Slower than the codes, so it comes after them. */
async function Balance({ account, setCounted }: { account: FawryAccount; setCounted: SetAmount }) {
  const b = await loadBalance(account);
  const form = b === "card" || (typeof b !== "string" && b.counted) ? <CountedBalance key="count" at={account.counted?.at ?? null} save={setCounted} /> : null;
  if (typeof b === "string")
    return (
      <>
        <p className="p-meta">رصيد ميتا مش ظاهر: {problemText(b)}</p>
        {form}
      </>
    );
  const nf = (v: number) => v.toLocaleString("en-US");
  return (
    <>
      <p className="fw-balance">
        الرصيد على ميتا {b.counted ? "حوالي " : ""}<b className={`num ${isLow(account, b) ? "is-bad" : ""}`}>{nf(b.balance)}</b> ج.م
        {b.due ? (
          <>
            ، عليه مستحق <b className="num">{nf(b.due)}</b> فيتبقى <b className="num">{nf(b.left)}</b>
          </>
        ) : null}
        {b.hours === null ? null : (
          <>
            ، يكفي حوالي <b className={`num ${b.hours < 12 ? "is-bad" : ""}`}>{nf(b.hours)}</b> ساعة
          </>
        )}
        . صرف النهارده <b className="num">{nf(b.todaySpend)}</b> ج.م.{b.counted ? " الرصيد محسوب من آخر رقم اتكتب وسجل الشحن والخصم على ميتا." : ""}
      </p>
      {form}
    </>
  );
}

/** The team's page of one account's codes. */
export function FawryPage({ account, data, here, actions, setSafe, setCounted }: { account: FawryAccount; data: Codes; here: string; actions: FawryActions; setSafe: SetAmount; setCounted: SetAmount }) {
  return (
    <div className="cx">
      <header className="cx-head">
        <h1>{account.name}</h1>
      </header>
      <Suspense fallback={<p className="p-meta">بنقرا رصيد ميتا…</p>}>
        <Balance account={account} setCounted={setCounted} />
      </Suspense>
      <SafeBalance safe={account.safe} save={setSafe} />
      <FawryBoard data={data} here={here} actions={actions} />
    </div>
  );
}
