import { requireAdmin } from "@/lib/admin/auth";
import { adminSnapshot } from "@/lib/admin/data";
import { Empty, PageHead, Status } from "@/components/portal/Bits";
import { Filters, SignupsSetup, SourceErrors } from "@/components/admin/AdminBits";
import { formatDate } from "@/lib/portal/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "طلبات الشراكة · لوحة المدير" };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const TRACKS = [
  { key: "referral", label: "شراكة إحالة" },
  { key: "solution", label: "شراكة حلول" },
  { key: "buyer", label: "ميديا باير" },
];

/** wa.me wants digits only, with the country code; Egyptian 01… numbers get 20. */
function whatsapp(phone: string) {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "20" + d.slice(1);
  return d.length >= 8 ? `https://wa.me/${d}` : null;
}

export default async function AdminPartnersPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requireAdmin();
  const [{ type = "all" }, { partners, errors }] = await Promise.all([
    searchParams,
    adminSnapshot({ signups: false, tickets: false, partners: true }),
  ]);
  const all = partners ?? [];
  const active = TRACKS.some((t) => t.key === type) ? type : "all";
  const labelOf = (key: string) => TRACKS.find((t) => t.key === key)?.label;
  const list = active === "all" ? all : all.filter((p) => p.track === labelOf(active));
  const now = Date.now();

  return (
    <>
      <PageHead
        title="طلبات الشراكة"
        lead="الشركات اللي قدّمت من صفحة الشركاء على الموقع. الأحدث فوق، واللي وصل في آخر 7 أيام عليه «جديد»."
      />
      <SourceErrors errors={errors} />
      {partners === null && !errors.length ? <SignupsSetup /> : null}

      <Filters
        base="/admin/partners"
        param="type"
        active={active}
        items={[
          { key: "all", label: "الكل", count: all.length },
          ...TRACKS.map((t) => ({ key: t.key, label: t.label, count: all.filter((p) => p.track === t.label).length })),
        ]}
      />

      {list.length ? (
        <div className="p-list">
          {list.map((p) => {
            const wa = whatsapp(p.phone);
            const fresh = now - new Date(p.created).getTime() < WEEK_MS;
            return (
              <article key={p.id} className="card p-card a-ticket">
                <div className="a-client-head">
                  <h2>{p.company || "بدون اسم شركة"}</h2>
                  {fresh ? <Status label="جديد" tone="info" /> : null}
                </div>
                <span className="p-meta">
                  {[p.name, p.track || "نوع الشراكة غير محدد", formatDate(p.created)].filter(Boolean).join(" · ")}
                </span>
                {p.service ? <p className="a-msg">مجال الخدمة: {p.service}</p> : null}
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px", alignItems: "center", fontSize: 15 }}>
                  <a href={`tel:${p.phone}`} dir="ltr" className="p-link">
                    {p.phone}
                  </a>
                  {wa ? (
                    <a href={wa} target="_blank" rel="noopener noreferrer" className="p-link">
                      واتساب ←
                    </a>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty>{partners === null ? "محتاج مفتاح Supabase علشان تظهر." : "مفيش طلبات هنا لسه."}</Empty>
      )}
    </>
  );
}
