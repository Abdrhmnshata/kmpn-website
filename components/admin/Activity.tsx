import Link from "next/link";
import { notFound } from "next/navigation";
import { Filters, SignupsSetup, SourceErrors } from "@/components/admin/AdminBits";
import { Empty, PageHead, Status } from "@/components/portal/Bits";
import {
  activityAccount,
  activitySnapshot,
  type ActivityAccount,
  type ActivityClient,
  type ActivityState,
} from "@/lib/admin/activity";
import type { DeviceType } from "@/lib/portal/device";
import { formatAgo, formatDateTime } from "@/lib/portal/format";
import { PORTAL_NAV } from "@/lib/portal/nav";
import { VISITS_SHOWN, listVisits, type Visit } from "@/lib/supabase/visits";

/**
 * «سجل النشاط», shared by the director (/admin/activity) and the team
 * (/team/activity): the pages check who may open them.
 */

const STATE: Record<ActivityState, [string, string]> = {
  recent: ["دخل في آخر 7 أيام", "ok"],
  quiet: ["بقاله أكتر من 7 أيام", "warn"],
  never: ["مدخلش خالص", "bad"],
  off: ["مش على البوابة", "off"],
};

const DEVICE: Record<DeviceType, string> = { phone: "موبايل", tablet: "تابلت", desktop: "كمبيوتر" };

type SeenOn = {
  device_type: DeviceType | null;
  device: string | null;
  os: string | null;
  browser: string | null;
  country: string | null;
  city: string | null;
};

const COUNTRY = new Intl.DisplayNames("ar", { type: "region" });

/** Vercel names cities in English; the ones our clients are usually in. */
const CITY: Record<string, string> = {
  Cairo: "القاهرة",
  Giza: "الجيزة",
  Alexandria: "الإسكندرية",
  Mansoura: "المنصورة",
  Tanta: "طنطا",
  Riyadh: "الرياض",
  Jeddah: "جدة",
  Mecca: "مكة",
  Medina: "المدينة المنورة",
  Dammam: "الدمام",
  Dubai: "دبي",
  "Abu Dhabi": "أبوظبي",
  "Kuwait City": "مدينة الكويت",
  Doha: "الدوحة",
};

/** The everyday name where the official one is long. */
const COUNTRY_SHORT: Record<string, string> = { SA: "السعودية", AE: "الإمارات" };

function countryName(code: string) {
  if (COUNTRY_SHORT[code]) return COUNTRY_SHORT[code];
  try {
    return COUNTRY.of(code) ?? code;
  } catch {
    return code;
  }
}

const place = (v: SeenOn) =>
  [v.city && (CITY[v.city] ?? v.city), v.country && countryName(v.country)].filter(Boolean).join("، ");

/** "iPhone" or "كمبيوتر" on top, "iOS 18 · Safari" under it. */
function DeviceCell({ v, label }: { v: SeenOn | null; label?: string }) {
  return (
    <div className="v-cell">
      {label ? <span className="v-label">{label}</span> : null}
      {v?.device_type ? (
        <>
          <strong>
            <bdi>{v.device ?? DEVICE[v.device_type]}</bdi>
          </strong>
          <span className="p-meta">
            <bdi>{[v.os, v.browser].filter(Boolean).join(" · ")}</bdi>
          </span>
          {label ? <span className="p-meta">{place(v) || "المكان غير معروف"}</span> : null}
        </>
      ) : (
        <span className="p-meta">غير معروف</span>
      )}
    </div>
  );
}

function When({ label, iso }: { label: string; iso: string | null }) {
  return (
    <div className="v-cell">
      <span className="v-label">{label}</span>
      {iso ? (
        <>
          <strong>{formatAgo(iso)}</strong>
          <span className="p-meta">{formatDateTime(iso)}</span>
        </>
      ) : (
        <span className="p-meta">غير معروف</span>
      )}
    </div>
  );
}

function AccountRow({ a, base }: { a: ActivityAccount; base: string }) {
  return (
    <li className="v-row">
      <div className="v-cell v-who">
        {a.name ? <strong>{a.name}</strong> : null}
        <span className={a.name ? "p-meta v-email" : "v-email"}>{a.email}</span>
        {!a.userId ? (
          <span className="p-meta">لسه معملش حساب</span>
        ) : !a.lastAt ? (
          <span className="p-meta">{a.verified ? "عمل حساب ومدخلش" : "عمل حساب ومأكدش الإيميل"}</span>
        ) : null}
      </div>
      {a.lastAt ? (
        <>
          <When label="أول مرة" iso={a.firstAt} />
          <When label="آخر مرة" iso={a.lastAt} />
          <DeviceCell v={a.seen} label="آخر جهاز ومكان" />
          <div className="v-cell v-more">
            <Link href={`${base}/${a.userId}`} prefetch={false} className="p-link">
              {a.visits ? `كل الزيارات (${a.visits}) ←` : "التفاصيل ←"}
            </Link>
          </div>
        </>
      ) : null}
    </li>
  );
}

function ClientCard({ c, base, href }: { c: ActivityClient; base: string; href: string | null }) {
  const [label, tone] = STATE[c.state];
  return (
    <section className="card v-client">
      <div className="v-client-head">
        <h2>
          {href ? (
            <Link href={href} prefetch={false}>
              {c.client.company}
            </Link>
          ) : (
            c.client.company
          )}
        </h2>
        <Status label={label} tone={tone} />
      </div>
      {c.accounts.length ? (
        <ul className="v-rows">
          {c.accounts.map((a) => (
            <AccountRow key={a.email} a={a} base={base} />
          ))}
        </ul>
      ) : (
        <p className="p-meta">تعاقده ساري، ومفيش إيميل مضاف له على البوابة.</p>
      )}
    </section>
  );
}

/** Shown until the visits table exists. */
function LogSetup() {
  return (
    <div className="p-banner">
      <strong>تسجيل الزيارات لسه متشغلش.</strong> شغّل ملف{" "}
      <code dir="ltr">supabase/migrations/0002_portal_visits.sql</code> مرة واحدة في Supabase ← SQL Editor. لحد ما يشتغل،
      اللي ظاهر هنا هو آخر تسجيل دخول بس.
    </div>
  );
}

export async function ActivityPage({
  base,
  filter = "all",
  clientHref,
  withUnlinked,
}: {
  base: string;
  filter?: string;
  clientHref: (c: ActivityClient) => string | null;
  withUnlinked: boolean;
}) {
  const { clients, unlinked, hasKey, hasLog, errors } = await activitySnapshot();
  const states = Object.keys(STATE) as ActivityState[];
  const active = states.find((s) => s === filter) ?? "all";
  const list = active === "all" ? clients : clients.filter((c) => c.state === active);

  return (
    <>
      <PageHead
        title="سجل النشاط"
        lead="مين دخل من العملاء على بوابته، أول مرة وآخر مرة إمتى، ومن أنهي جهاز ومكان. المواعيد بتوقيت القاهرة، والمكان تقريبي من شبكة الإنترنت. دخول فريق كامبين مش محسوب."
      />
      <SourceErrors errors={errors} />
      {!hasKey ? <SignupsSetup /> : !hasLog ? <LogSetup /> : null}
      {hasKey ? (
        <>
          <Filters
            base={base}
            param="filter"
            active={active}
            items={[
              { key: "all", label: "الكل", count: clients.length },
              ...states.map((s) => ({
                key: s,
                label: STATE[s][0],
                count: clients.filter((c) => c.state === s).length,
              })),
            ]}
          />
          {list.length ? (
            <div className="v-clients">
              {list.map((c) => (
                <ClientCard key={c.client.id} c={c} base={base} href={clientHref(c)} />
              ))}
            </div>
          ) : (
            <Empty>مفيش عملاء هنا.</Empty>
          )}
          {withUnlinked && active === "all" && unlinked.length ? (
            <div className="v-clients">
              <section className="card v-client">
                <div className="v-client-head">
                  <h2>حسابات مش مربوطة بعميل</h2>
                  <Link href="/admin/signups?filter=waiting" prefetch={false} className="p-link" style={{ fontSize: 14 }}>
                    اربطهم ←
                  </Link>
                </div>
                <ul className="v-rows">
                  {unlinked.map((a) => (
                    <AccountRow key={a.email} a={a} base={base} />
                  ))}
                </ul>
              </section>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}

const PAGE_LABEL = new Map(PORTAL_NAV.map((p) => [p.key, p.label]));

function VisitRow({ v }: { v: Visit }) {
  const minutes = Math.round((new Date(v.last_seen_at).getTime() - new Date(v.started_at).getTime()) / 60_000);
  return (
    <li className="v-row">
      <div className="v-cell">
        <strong>{formatDateTime(v.started_at)}</strong>
        <span className="p-meta">
          {v.source === "login" ? "تسجيل دخول من قبل السجل" : minutes ? `فضل حوالي ${minutes} دقيقة` : "أقل من دقيقة"}
        </span>
      </div>
      <DeviceCell v={v} />
      <div className="v-cell">
        <span>{place(v) || <span className="p-meta">المكان غير معروف</span>}</span>
      </div>
      <div className="v-cell">
        <span className="p-meta">{v.pages.map((p) => PAGE_LABEL.get(p) ?? p).join("، ")}</span>
      </div>
    </li>
  );
}

/** One account's visits, newest first. */
export async function ActivityAccountPage({
  base,
  userId,
  withUnlinked,
}: {
  base: string;
  userId: string;
  withUnlinked: boolean;
}) {
  // The visits are read only once the id is known to be a client's account.
  const found = await activityAccount(userId, { withUnlinked });
  if (!found) notFound();
  const { account: a, companies } = found;
  const visits = await listVisits(userId);

  return (
    <>
      <Link href={base} prefetch={false} className="p-link a-back">
        → سجل النشاط
      </Link>
      <PageHead title={a.name || a.email} lead={companies.join("، ") || "مش مربوط بعميل"} />
      <section className="card v-client">
        <ul className="v-rows">
          <AccountRowHead a={a} />
        </ul>
      </section>
      <section className="card v-client v-visits">
        <div className="v-client-head">
          <h2>الزيارات</h2>
          {a.visits && a.visits > visits.length ? (
            <span className="p-meta">
              آخر {VISITS_SHOWN} من {a.visits}
            </span>
          ) : null}
        </div>
        {visits.length ? (
          <ul className="v-rows">
            {visits.map((v) => (
              <VisitRow key={v.id} v={v} />
            ))}
          </ul>
        ) : (
          <Empty>مفيش زيارات متسجلة لسه. آخر تسجيل دخول كان قبل تشغيل السجل.</Empty>
        )}
      </section>
    </>
  );
}

function AccountRowHead({ a }: { a: ActivityAccount }) {
  return (
    <li className="v-row" style={{ borderTop: 0 }}>
      <div className="v-cell v-who">
        <span className="v-label">الإيميل</span>
        <span className="v-email">{a.email}</span>
      </div>
      <When label="أول مرة" iso={a.firstAt} />
      <When label="آخر مرة" iso={a.lastAt} />
      <DeviceCell v={a.seen} label="آخر جهاز ومكان" />
    </li>
  );
}
