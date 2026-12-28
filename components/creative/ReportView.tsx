import Link from "next/link";
import { Empty } from "@/components/portal/Bits";
import type { Report } from "@/lib/creative/report";
import type { Account } from "@/lib/creative/types";
import { fmt, fmtSpan, moneyUnit, rates } from "@/lib/creative/verdict";
import { EditGoals, type ClientChoice, type FormState } from "./AccountForms";
import { Board } from "./Board";
import { DayChart } from "./DayChart";
import { Delta } from "./Delta";
import type { LoadDays } from "./Details";
import type { LoadSeries } from "./explore/Charts";
import { Explorer } from "./explore/Explorer";
import { SyncButton, type SyncState } from "./SyncButton";
import { problemText } from "./problems";
import "./creative.css";

/** One ad account's creative report. The page gives it the data and what its buttons do. */

const WHEN = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Cairo",
});

export type ReportActions = {
  sync?: () => Promise<SyncState>;
  /** The director only. */
  goals?: { save: (state: FormState, form: FormData) => Promise<FormState>; clients: ClientChoice[] };
  loadDays: LoadDays;
  /** The team only, with the ready-made reports. */
  loadSeries?: LoadSeries;
};

export function ReportView({
  account,
  others,
  report,
  home,
  actions,
  videoBase,
}: {
  account: Account;
  others: Pick<Account, "slug" | "name">[];
  report: Report | null;
  /** Where the solutions page is; this report is under it. */
  home: string;
  actions: ReportActions;
  videoBase: string | null;
}) {
  const base = `${home}/creative-reporting`;
  const here = `${base}/${account.slug}`;

  return (
    <div className="cx">
        <nav className="cx-accounts-nav" aria-label="الحساب الإعلاني">
          <Link href={base} prefetch={false}>
            كل الحسابات
          </Link>
          {[account, ...others]
            .sort((a, b) => a.name.localeCompare(b.name, "ar"))
            .map((o) => (
              <Link key={o.slug} href={`${base}/${o.slug}`} prefetch={false} aria-current={o.slug === account.slug ? "page" : undefined}>
                {o.name}
              </Link>
            ))}
        </nav>

        <header className="cx-head">
          <h1>{account.name}</h1>
          <div className="cx-head-side">
            {actions.sync ? <SyncButton action={actions.sync} first={!account.syncedTo} /> : null}
            {account.lastSyncAt ? <span className="p-meta">آخر تحديث {WHEN.format(new Date(account.lastSyncAt))}، وبيتحدّث لوحده كل ساعة تقريبًا</span> : null}
          </div>
        </header>
        {account.lastError ? (
          <p role="alert" className="p-notice p-notice-err">
            آخر تحديث ماكملش: {problemText(account.lastError)}
          </p>
        ) : null}

        {report ? (
          <ReportBody account={account} report={report} here={here} actions={actions} videoBase={videoBase} />
        ) : (
          <Empty>لسه مفيش أرقام للحساب ده. دوس «هات الأرقام من ميتا» وسيب الصفحة مفتوحة لحد ما تخلص.</Empty>
        )}
    </div>
  );
}

/** The report itself, in the team's page and, without what is KMPN's own, in the client's portal. */
export function ReportBody({
  account,
  report,
  here,
  keep = {},
  actions,
  videoBase,
}: {
  account: Account;
  report: Report;
  /** This report's address. */
  here: string;
  /** What its links must carry along (which account, in the client's portal). */
  keep?: Record<string, string>;
  actions: ReportActions;
  videoBase: string | null;
}) {
  const { range, before, total, totalBefore: old } = report;
  const now = rates(total);
  const was = old ? rates(old) : null;
  const money = moneyUnit(account.currency);
  const custom = range.id === "custom";
  const href = (p: Record<string, string>) => `${here}?${new URLSearchParams({ ...keep, ...(report.salesOnly ? {} : { ads: "all" }), ...p })}`;
  const tone = !report.bar || now.roas === null ? "" : now.roas >= report.bar.target ? "is-good" : now.roas >= report.bar.floor ? "is-ok" : "is-bad";
  const tiles = [
    { label: "الإنفاق", text: fmt.int(total.spend), unit: money, delta: <Delta now={total.spend} before={old?.spend ?? null} better={0} /> },
    { label: "المبيعات", text: fmt.int(total.value), unit: money, delta: <Delta now={total.value} before={old?.value ?? null} better={1} /> },
    { label: "الطلبات", text: fmt.int(total.purchases), unit: "", delta: <Delta now={total.purchases} before={old?.purchases ?? null} better={1} /> },
    { label: "تكلفة الطلب", text: fmt.int(now.cpa), unit: money, delta: <Delta now={now.cpa} before={was?.cpa ?? null} better={-1} /> },
    { label: "نسبة النقر", text: fmt.pct(now.ctr), unit: "", delta: <Delta now={now.ctr} before={was?.ctr ?? null} better={1} /> },
  ];

  return (
    <>
      <div className="cx-range">
        <nav className="work-chips" aria-label="المدة">
          {report.presets.map((p) => (
            <Link
              key={p.id}
              href={href({ range: p.id })}
              prefetch={false}
              scroll={false}
              className="work-chip"
              aria-current={p.id === range.id ? "page" : undefined}
            >
              {p.label}
            </Link>
          ))}
        </nav>
        <form action={here} className="cx-dates">
          <input type="hidden" name="range" value="custom" />
          {Object.entries(keep).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          {report.salesOnly ? null : <input type="hidden" name="ads" value="all" />}
          <label>
            من <input key={range.from} type="date" name="from" required min={account.loadedFrom ?? undefined} max={account.syncedTo ?? undefined} defaultValue={range.from} />
          </label>
          <label>
            لـ <input key={range.to} type="date" name="to" required min={account.loadedFrom ?? undefined} max={account.syncedTo ?? undefined} defaultValue={range.to} />
          </label>
          <button type="submit" className="cx-link">
            اعرض
          </button>
        </form>
        <p className="p-meta">
          <bdi>{fmtSpan(range.from, range.to)}</bdi>
          {before ? (
            <>
              {" "}
              · مقارنة بـ <bdi>{fmtSpan(before.from, before.to)}</bdi>
            </>
          ) : null}
          {report.hasOther || !report.salesOnly ? (
            <>
              {" · "}
              {report.salesOnly ? "حملات المبيعات بس" : "كل الحملات"}{" "}
              <Link
                href={`${here}?${new URLSearchParams({
                  ...keep,
                  range: range.id,
                  ...(custom ? { from: range.from, to: range.to } : {}),
                  ...(report.salesOnly ? { ads: "all" } : {}),
                })}`}
                prefetch={false}
                scroll={false}
                className="p-link"
              >
                {report.salesOnly ? "اعرض كل الحملات" : "اعرض المبيعات بس"}
              </Link>
            </>
          ) : null}
        </p>
      </div>

      <section className="cx-top" aria-label="ملخص المدة">
        <div className="cx-roas">
          <span className="cx-roas-label">العائد على الإنفاق</span>
          <strong className={`num ${tone}`}>{fmt.roas(now.roas)}</strong>
          <span className="cx-roas-foot">
            <Delta now={now.roas} before={was?.roas ?? null} better={1} />
            {account.target ? (
              <span>
                الهدف <bdi className="num">{fmt.roas(account.target)}</bdi>
                {account.floor && account.floor !== account.target ? (
                  <>
                    {" "}
                    · الحد الأدنى <bdi className="num">{fmt.roas(account.floor)}</bdi>
                  </>
                ) : null}
              </span>
            ) : actions.goals ? (
              <span>لسه مفيش هدف للحساب، فالقرارات مش ظاهرة.</span>
            ) : null}
          </span>
        </div>
        <dl className="cx-tiles">
          {tiles.map((t) => (
            <div key={t.label}>
              <dt>{t.label}</dt>
              <dd>
                <b className="num">{t.text}</b>
                {t.unit && t.text !== "—" ? <small>{t.unit}</small> : null}
              </dd>
              {t.delta}
            </div>
          ))}
        </dl>
      </section>
      {actions.goals ? (
        <EditGoals
          action={actions.goals.save}
          clients={actions.goals.clients}
          target={account.target}
          floor={account.floor}
          customer={account.customerId}
        />
      ) : null}

      {report.creatives.length ? (
        <>
          <section className="cx-block" aria-labelledby="cx-days">
            <div className="cx-block-head">
              <h2 id="cx-days">يوم بيوم</h2>
            </div>
            <DayChart days={report.days} from={range.from} to={range.to} currency={account.currency} target={account.target} />
          </section>
          {report.ads && actions.loadSeries ? (
            <Explorer
              ads={report.ads}
              creatives={report.creatives}
              bar={report.creatives.some((c) => c.verdict) ? report.bar : null}
              target={account.target}
              currency={account.currency}
              from={range.from}
              to={range.to}
              compared={before !== null}
              file={account.slug}
              videoBase={videoBase}
              loadDays={actions.loadDays}
              loadSeries={actions.loadSeries}
            />
          ) : (
            <Board
              key={`${range.from} ${range.to} ${report.salesOnly}`}
              creatives={report.creatives}
              currency={account.currency}
              from={range.from}
              to={range.to}
              compared={before !== null}
              file={`${account.slug}-creatives-${range.from}-${range.to}`}
              videoBase={videoBase}
              loadDays={actions.loadDays}
            />
          )}
        </>
      ) : (
        <Empty>مفيش إنفاق في المدة دي.</Empty>
      )}
      <p className="p-meta">
        الأرقام زي ما ميتا بتقيسها، بنفس إسناد كل مجموعة إعلانات في Ads Manager. آخر 7 أيام ممكن تزيد لسه، لأن ميتا بتضيف الطلبات بأثر رجعي.
      </p>
    </>
  );
}
