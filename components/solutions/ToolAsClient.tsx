import Link from "next/link";
import { Empty, PageHead } from "@/components/portal/Bits";
import { ClientBalance } from "@/components/fawry/ClientBalance";
import { ClientCodes } from "@/components/fawry/ClientCodes";
import { fawryAccounts, loadCodes } from "@/lib/fawry/data";
import { previewHref } from "@/lib/portal/nav";
import { CLIENT_LABEL, CLIENT_PAGE, CREATIVE, FAWRY } from "@/lib/solutions/registry";
import { bare, type ClientTool } from "@/lib/solutions/shares";

/** A solution, or the list of them, inside the director's "view as client": read only. `tab` is "tools" or "tools/…". */
export async function ToolAsClient({ tools, base, tab, month, customerIds }: { tools: ClientTool[]; base: string; tab: string; month?: string; customerIds: string[] }) {
  const open = tools.find((t) => CLIENT_PAGE[t.solution.id] === `/portal/${tab}`);
  if (open?.solution.id === FAWRY) {
    const mine = customerIds.map(bare);
    const account = (await fawryAccounts())?.find((a) => mine.includes(a.customerId ?? ""));
    return (
      <>
        <PageHead title="شحن الإعلانات" lead="انسخ الكود، ادفعه عن طريق فوري، ثم اضغط «تم الدفع»." />
        {account ? (
          <>
            <ClientBalance account={account} />
            <ClientCodes data={await loadCodes(account, month)} here={previewHref(base, CLIENT_PAGE[FAWRY])} />
          </>
        ) : (
          <Empty>مفيش حساب أكواد مربوط بالعميل ده، فالصفحة مش هتفتح له.</Empty>
        )}
      </>
    );
  }
  if (open?.solution.id === CREATIVE) {
    return (
      <>
        <PageHead title="أداء المحتوى الإعلاني" />
        <Empty>
          العميل بيشوف هنا تقريره من غير أحكام الفريق.{" "}
          <Link href="/team/solutions/creative-reporting" prefetch={false} className="p-link">
            افتح نسخة الفريق
          </Link>
        </Empty>
      </>
    );
  }
  return (
    <>
      <PageHead title="أدواتك" lead="أدوات بناها فريق كامبين وشاركها معك." />
      <div className="p-grid">
        {tools.map(({ solution, href }) => (
          <Link key={solution.id} href={previewHref(base, href)} prefetch={false} className="card p-card">
            <h2 className="p-sub">
              <bdi>{CLIENT_LABEL[solution.id] ?? solution.name}</bdi>
            </h2>
          </Link>
        ))}
      </div>
    </>
  );
}
