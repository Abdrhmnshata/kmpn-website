import { requireAdmin } from "@/lib/admin/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getClient } from "@/lib/portal/notion";
import { adminSnapshot } from "@/lib/admin/data";
import { Status } from "@/components/portal/Bits";
import { accessLabel } from "@/components/admin/AdminBits";
import { AddEmail, EmailChip, SectionsForm } from "@/components/admin/AdminForms";
import { customerStatus, serviceLabel } from "@/lib/portal/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "العميل · لوحة المدير" };

/** One KC row: who opens its portal, and which sections it gets. */
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  // From the dashboard's shared cache; a row added in the last 30 seconds is read fresh.
  const { signups, clientById } = await adminSnapshot({ tickets: false });
  const c = clientById(id) ?? (await getClient(id));
  if (!c) notFound();
  // What each address may see is changed on its account's page, once it has signed up.
  const accountPage = (email: string) => {
    const account = signups?.find((s) => s.email === email);
    return account ? `/admin/signups?open=${account.id}` : undefined;
  };
  const [label, tone] = customerStatus(c.status);
  const back = c.internal
    ? { href: "/admin/internal", label: "المشاريع الداخلية" }
    : { href: "/admin/clients", label: "كل العملاء" };

  return (
    <>
      <Link href={back.href} prefetch={false} className="p-link a-back">
        → {back.label}
      </Link>
      <header className="p-head a-detail-head">
        <h1>{c.company}</h1>
        <Status label={label} tone={tone} />
        <Link href={`/admin/view/${c.id}`} prefetch={false} className="p-link a-view">
          شوف بوابته ←
        </Link>
      </header>
      {c.services.length ? <p className="p-meta a-detail-services">{c.services.map(serviceLabel).join(" · ")}</p> : null}

      <section className="card p-card a-client">
        <div className="a-block">
          <strong className="a-block-title">الإيميلات اللي تدخل بوابته</strong>
          <div className="a-chips">
            {c.emails.length ? (
              c.accounts.map((a) => (
                <EmailChip
                  key={a.email}
                  clientId={c.id}
                  email={a.email}
                  sees={accessLabel(a.access, c.open)}
                  href={accountPage(a.email)}
                />
              ))
            ) : (
              <span className="p-meta">مفيش إيميلات لسه.</span>
            )}
          </div>
          <AddEmail clientId={c.id} />
          <p className="p-meta">
            الإيميل اللي تضيفه هنا بيشوف كل أقسام العميل. لو موظف ومحتاج أقسام أو موارد معيّنة بس، اربطه من{" "}
            <Link href="/admin/signups" prefetch={false} className="p-link">
              المسجّلين
            </Link>
            .
          </p>
        </div>

        <div className="a-block">
          <strong className="a-block-title">الأقسام اللي يشوفها</strong>
          <SectionsForm clientId={c.id} open={c.open} isDefault={c.sections === null} />
        </div>
      </section>
    </>
  );
}
