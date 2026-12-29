import Link from "next/link";

/** The portal's home for someone on the team who is linked to no client: the way to the team's page. */
export function TeamAtPortal({ name, clients, href = "/team" }: { name: string; clients: boolean; href?: string }) {
  return (
    <>
      <h1 className="p-hello">
        مرحبًا،
        <br />
        {name}
      </h1>
      <div className="p-banner">
        <strong>إنت من فريق كامبين.</strong> البوابة دي للعملاء، وحسابك مش مربوط بعميل. افتح{" "}
        <Link href={href} prefetch={false} className="p-link">
          {clients ? "بوابات العملاء" : "صفحة الفريق"}
        </Link>
        {clients ? " وشوف بوابة أي عميل زي ما هو شايفها، وأكّد استلام الموارد اللي رفعها." : "، ولوحتك هتبقى هناك قريبًا."}
      </div>
    </>
  );
}

/** Above a client's home when the same account is a partner too. */
export function AlsoPartner({ href = "/partner" }: { href?: string }) {
  return (
    <div className="p-banner">
      <strong>أنتم أيضًا شركاء لكامبين.</strong>{" "}
      <Link href={href} prefetch={false} className="p-link">
        افتح بوابة الشركاء
      </Link>
    </div>
  );
}
