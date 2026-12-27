import Link from "next/link";
import { Empty } from "@/components/portal/Bits";
import type { MetaAccount } from "@/lib/creative/meta";
import type { AccountSummary } from "@/lib/creative/report";
import { lastFullDay } from "@/lib/creative/types";
import { fmt, fmtDay, moneyUnit, rates } from "@/lib/creative/verdict";
import { AddAccount, type ClientChoice, type FormState } from "./AccountForms";
import { Delta } from "./Delta";
import { problemText } from "./problems";
import "./creative.css";

/** The ad accounts with a creative report, each with its last 7 days. */

export type AddProps = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  accounts: MetaAccount[];
  clients: ClientChoice[];
  since: string;
};

export function AccountsView({
  accounts,
  home,
  setup,
  add,
  addProblem,
}: {
  accounts: AccountSummary[];
  home: string;
  /** The tables or the key are not there yet. */
  setup?: boolean;
  /** The director only. */
  add?: AddProps;
  /** Why Meta's accounts could not be listed. */
  addProblem?: string;
}) {
  return (
    <div className="cx">
        <p className="cx-lead">أداء كل كرييتيف في كل حساب إعلاني، من ميتا على طول. الأرقام هنا لآخر 7 أيام.</p>

        {setup ? (
          <div className="p-banner">
            <strong>فاضل خطوة تجهيز.</strong> شغّل ملف <code dir="ltr">0005_creative_reporting.sql</code> في Supabase مرة واحدة، واتأكد إن{" "}
            <code dir="ltr">SUPABASE_SERVICE_ROLE_KEY</code> موجود على Vercel.
          </div>
        ) : accounts.length ? (
          <ul className="cx-accounts">
            {accounts.map(({ account: a, now, before }) => {
              const r = now ? rates(now) : null;
              const tone = !r?.roas || !a.target ? "" : r.roas >= a.target ? "is-good" : r.roas >= (a.floor ?? a.target) ? "is-ok" : "is-bad";
              return (
                <li key={a.id}>
                  <Link href={`${home}/creative-reporting/${a.slug}`} prefetch={false} className="card cx-account">
                    <h2>{a.name}</h2>
                    {now && r ? (
                      <dl>
                        <div>
                          <dt>العائد</dt>
                          <dd>
                            <b className={`num ${tone}`}>{fmt.roas(r.roas)}</b>
                            <Delta now={r.roas} before={before ? rates(before).roas : null} better={1} />
                          </dd>
                        </div>
                        <div>
                          <dt>الإنفاق</dt>
                          <dd>
                            <b className="num">{fmt.short(now.spend)}</b> <small>{moneyUnit(a.currency)}</small>
                          </dd>
                        </div>
                        <div>
                          <dt>الطلبات</dt>
                          <dd>
                            <b className="num">{fmt.int(now.purchases)}</b>
                          </dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="p-meta">لسه مفيش أرقام. افتحه وهات الأرقام من ميتا.</p>
                    )}
                    <p className={a.lastError ? "cx-account-foot is-bad" : "cx-account-foot"}>
                      {a.lastError ? problemText(a.lastError) : lastFullDay(a) ? <>آخر 7 أيام لحد {fmtDay(lastFullDay(a) ?? "")}</> : null}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>لسه مفيش حسابات إعلانية هنا.{add || addProblem ? "" : " المدير بيضيفها."}</Empty>
        )}

        {!setup && add ? <AddAccount {...add} /> : null}
        {!setup && addProblem ? (
          <p role="alert" className="p-notice p-notice-err">
            مش هينفع تضيف حسابات دلوقتي: {problemText(addProblem)}
          </p>
        ) : null}
    </div>
  );
}
