import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/portal/Bits";
import { myTools } from "@/lib/solutions/shares";

export const dynamic = "force-dynamic";
export const metadata = { title: "أدواتك · بوابة العملاء" };

/** The solutions the director shared with this client; a 404 when there are none, like the menu without it. */
export default async function ClientToolsPage() {
  const tools = await myTools();
  if (!tools.length) notFound();
  return (
    <>
      <PageHead title="أدواتك" lead="أدوات بناها فريق كامبين وشاركها معك." />
      <div className="p-grid">
        {tools.map(({ solution, href }) => {
          const body = (
            <>
              <h2 className="p-sub">
                <bdi>{solution.name}</bdi>
              </h2>
              {solution.what ? <p className="p-meta">{solution.what}</p> : null}
              <span className="p-link">افتح {href.startsWith("/") ? "←" : "↗"}</span>
            </>
          );
          return href.startsWith("/") ? (
            <Link key={solution.id} href={href} className="card p-card">
              {body}
            </Link>
          ) : (
            <a key={solution.id} href={href} target="_blank" rel="noopener noreferrer" className="card p-card">
              {body}
            </a>
          );
        })}
      </div>
    </>
  );
}
