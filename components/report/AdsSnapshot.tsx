import Link from "next/link";

const day = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long", timeZone: "UTC" });
const fmtDay = (d: string) => day.format(new Date(`${d}T12:00:00Z`));
const month = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { month: "long", timeZone: "UTC" });
const fmtMonth = (d: string) => month.format(new Date(`${d}T12:00:00Z`));
import { reportForCustomers } from "@/lib/reports/clients";
import { hasCreativeReport } from "@/lib/reports/creative";
import { loadMonthToDate } from "@/lib/reports/month-to-date";
import { change, fmtInt, fmtMoney, fmtPct, fmtRoas, metrics, roasTone } from "@/lib/reports/creative-metrics";
import { todayIn } from "@/lib/creative/types";
import { AdsRefresh } from "./AdsRefresh";

/** "7:45 م", on the ad account's own clock, with the day when it was not today. */
function fmtTime(at: string, timeZone: string) {
  const when = new Date(at);
  const dayOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(d);
  const today = dayOf(when) === dayOf(new Date());
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    ...(today ? {} : { day: "numeric", month: "long" }),
  }).format(when);
}

/**
 * The home's ad summary: this month up to now, its ended days against the
 * same days of last month, and the creatives that sold best
 * (lib/reports/month-to-date.ts). Read again every half hour while it is
 * open (./AdsRefresh.tsx).
 * Nothing at all for a client without one, or when it can't be read.
 */
export async function AdsSnapshot({ customerIds, reportHref }: { customerIds: string[]; reportHref: string }) {
  const client = reportForCustomers(customerIds);
  if (!client || !hasCreativeReport(client.slug)) return null;

  let s;
  try {
    s = await loadMonthToDate(client.slug);
  } catch (err) {
    console.error(`[ads-snapshot:${client.slug}]`, err);
    return null;
  }

  if (!s) return null;

  const now = metrics(s.total);
  // The change is counted on the days that have ended, on both sides.
  const done = s.ended ? metrics(s.ended.total) : null;
  const was = s.ended ? metrics(s.ended.before.total) : null;
  const today = s.to === todayIn(s.timezone);
  const money = s.currency === "EGP" ? "ج.م" : s.currency;
  const tiles = [
    { label: "الإنفاق", value: fmtMoney(now.spend), unit: money, c: done ? change(done.spend, was?.spend ?? null) : null, better: 0 },
    { label: "قيمة المبيعات", value: fmtMoney(now.value), unit: money, c: done ? change(done.value, was?.value ?? null) : null, better: 1 },
    { label: "العائد على الإنفاق", value: fmtRoas(now.roas), c: done ? change(done.roas, was?.roas ?? null) : null, better: 1, tone: roasTone(now.roas, s.target, s.floor) },
    { label: "الطلبات", value: fmtInt(now.purchases), c: done ? change(done.purchases, was?.purchases ?? null) : null, better: 1 },
  ];

  // Best sellers: ROAS among creatives with a real share of the spend.
  const floorSpend = s.total.spend * 0.03;
  const best = s.creatives
    .filter((c) => c.cur.spend >= floorSpend && c.cur.purchases > 0)
    .sort((a, b) => (metrics(b.cur).roas ?? 0) - (metrics(a.cur).roas ?? 0))
    .slice(0, 3);

  return (
    <section className="home-ads">
      <div className="home-ads-head">
        <div>
          <h2>ملخص الإعلانات</h2>
          <p className="p-meta">
            من أول الشهر حتى {today ? "اليوم، " : null}
            <bdi>{fmtDay(s.to)}</bdi>
            {s.syncedAt ? (
              <>
                {" · "}
                <AdsRefresh
                  slug={client.slug}
                  syncedAt={s.syncedAt}
                  age={Date.now() - Date.parse(s.syncedAt)}
                  time={fmtTime(s.syncedAt, s.timezone)}
                />
              </>
            ) : null}
          </p>
        </div>
        <Link href={reportHref} className="p-link">
          التقرير الكامل ←
        </Link>
      </div>
      <div className="home-ads-tiles">
        {tiles.map((t) => (
          <div key={t.label} className={`home-ads-tile${t.tone ? ` is-${t.tone}` : ""}`}>
            <span className="home-ads-label">{t.label}</span>
            <strong className="num">
              {t.value}
              {t.unit && t.value !== "—" ? <small>{t.unit}</small> : null}
            </strong>
            {t.c !== null && Number.isFinite(t.c) ? (
              <span
                className={`cr-delta ${
                  t.better === 0 || Math.abs(t.c) < 0.005 ? "" : t.c * t.better > 0 ? "up" : "down"
                }`}
              >
                <bdi>
                  {t.c > 0 ? "+" : ""}
                  {fmtPct(t.c)}
                </bdi>
              </span>
            ) : null}
          </div>
        ))}
      </div>
      {s.ended ? (
        <p className="p-meta home-ads-note">
          نسبة التغيّر محسوبة على الأيام المكتملة حتى <bdi>{fmtDay(s.ended.to)}</bdi>، مقارنة بالأيام نفسها من{" "}
          {fmtMonth(s.ended.before.from)}.
        </p>
      ) : null}
      {best.length ? (
        <div className="home-best">
          <h3>الأعلى عائدًا هذا الشهر</h3>
          <ul>
            {best.map((c) => {
              const m = metrics(c.cur);
              return (
                <li key={c.key}>
                  <Link href={reportHref} className="home-best-item">
                    <span className="home-best-cover">
                      {c.cover ? (
                        // A signed link that ends within the hour; no next/image.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.cover} alt="" loading="lazy" />
                      ) : null}
                    </span>
                    <span className="home-best-text">
                      <span className="home-best-name">{c.name}</span>
                      <span className="p-meta">
                        <span className="num">{fmtInt(m.purchases)}</span> طلب ·{" "}
                        <span className="num">{fmtMoney(m.spend, true)}</span> {money}
                      </span>
                    </span>
                    <b className={`home-best-roas is-${roasTone(m.roas, s.target, s.floor) || "none"} num`}>
                      {fmtRoas(m.roas)}
                    </b>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export function AdsSnapshotSkeleton() {
  return <section className="home-ads home-ads-loading" aria-hidden="true" />;
}
