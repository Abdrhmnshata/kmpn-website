import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { PartnerView, type PartnerQuery } from "@/components/partners/PartnerView";
import { signOut } from "@/app/auth-actions";
import { isAdminEmail } from "@/lib/admin/auth";
import { getPartner, partnerCard, partnerFor } from "@/lib/partners/notion";
import { buyerRates } from "@/lib/partners/rates";
import { requireUser } from "@/lib/supabase/auth";
import { referClient, sendFeedback } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "بوابة الشركاء · كامبين", robots: { index: false } };

/** The partner's own portal: the partner whose "Portal Emails" in Notion holds the signed-in, confirmed address. */
export default async function PartnerPage({ searchParams }: { searchParams: Promise<PartnerQuery> }) {
  const q = await searchParams;
  const user = await requireUser("/partner");
  if (!user.verified) {
    return <Note title="أكّد بريدك الإلكتروني">افتح الرسالة التي أرسلناها إلى بريدك، ثم سجّل دخولك من جديد.</Note>;
  }

  const row = await partnerFor(user.email).catch((err) => {
    console.error("[partners] list:", err instanceof Error ? err.message : err);
    return undefined;
  });
  if (row === undefined) return <Note title="تعذّر تحميل بياناتك الآن">حدّث الصفحة بعد نصف دقيقة.</Note>;
  if (!row) {
    if (isAdminEmail(user.email)) redirect("/admin/partner-portal");
    notFound();
  }

  after(() => partnerCard(row));
  const partner = await getPartner(row);
  const href = (p: Record<string, string>) => (Object.keys(p).length ? `/partner?${new URLSearchParams(p)}` : "/partner");
  return (
    <PartnerView
      partner={partner}
      q={q}
      href={href}
      account
      feedback={(clientId) => sendFeedback.bind(null, clientId)}
      refer={referClient}
      rates={row.kind === "buyer" ? buyerRates() : undefined}
    />
  );
}

function Note({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="page">
      <div className="container" style={{ paddingBlock: 96, display: "grid", gap: 12, justifyItems: "start" }}>
        <h1 style={{ fontSize: 26 }}>{title}</h1>
        <p>{children}</p>
        <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <Link href="/partner" prefetch={false} className="btn-primary">
            تحديث الصفحة
          </Link>
          <form action={signOut}>
            <button type="submit" className="btn-outline">
              تسجيل الخروج
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
