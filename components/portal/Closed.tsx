import { pageWithheld } from "@/lib/portal/nav";
import { PageHead } from "./Bits";
import { ComingSoon } from "./V1Views";

/**
 * What a closed page shows: «قريبًا», or who to ask when this account was
 * not given it (lib/portal/access.ts).
 */
export function Closed({
  title,
  page,
  access: { open, withheld },
}: {
  title: string;
  /** The page's menu key (lib/portal/nav.ts). */
  page: string;
  access: { open: readonly string[]; withheld: readonly string[] };
}) {
  if (!pageWithheld(page, open, withheld)) return <ComingSoon title={title} />;
  return (
    <>
      <PageHead title={title} />
      <div className="card p-card p-soon">
        <p>هذا القسم غير متاح لحسابك. إن احتجته، تواصل مع فريق كامبين.</p>
      </div>
    </>
  );
}
