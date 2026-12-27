import { Suspense } from "react";
import { problemText } from "@/components/creative/problems";
import { isLow, loadBalance, type Codes, type FawryAccount } from "@/lib/fawry/data";
import { FawryBoard, type FawryActions } from "./FawryBoard";
import { SafeBalance, type SetSafe } from "./SafeBalance";
import "@/components/creative/creative.css";

/** The money left on Meta, to know when a new code is needed. Slower than the codes, so it comes after them. */
async function Balance({ account }: { account: FawryAccount }) {
  const b = await loadBalance(account);
  if (typeof b === "string") return <p className="p-meta">رصيد ميتا مش ظاهر: {problemText(b)}</p>;
  const nf = (v: number) => v.toLocaleString("en-US");
  return (
    <p className="fw-balance">
      الرصيد على ميتا <b className={`num ${isLow(account, b.balance) ? "is-bad" : ""}`}>{nf(b.balance)}</b> ج.م
      {b.hours === null ? null : (
        <>
          ، يكفي حوالي <b className={`num ${b.hours < 12 ? "is-bad" : ""}`}>{nf(b.hours)}</b> ساعة
        </>
      )}
      . صرف النهارده <b className="num">{nf(b.todaySpend)}</b> ج.م.
    </p>
  );
}

/** The team's page of one account's codes. */
export function FawryPage({ account, data, here, actions, setSafe }: { account: FawryAccount; data: Codes; here: string; actions: FawryActions; setSafe: SetSafe }) {
  return (
    <div className="cx">
      <header className="cx-head">
        <h1>{account.name}</h1>
      </header>
      <Suspense fallback={<p className="p-meta">بنقرا رصيد ميتا…</p>}>
        <Balance account={account} />
      </Suspense>
      <SafeBalance safe={account.safe} save={setSafe} />
      <FawryBoard data={data} here={here} actions={actions} />
    </div>
  );
}
