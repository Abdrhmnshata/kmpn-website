import { adminSnapshot } from "@/lib/admin/data";
import { isAdminEmail, requireAdmin } from "@/lib/admin/auth";
import { Empty, PageHead } from "@/components/portal/Bits";
import { Filters, SignupsSetup, SourceErrors } from "@/components/admin/AdminBits";
import { SignupRow, type ClientChoice } from "@/components/admin/SignupRow";
import type { AdminClient } from "@/lib/portal/notion";
import { formatDate } from "@/lib/portal/format";
import { reportForCustomers } from "@/lib/reports/clients";
import { solutionChoices } from "@/lib/solutions/choices";

export const dynamic = "force-dynamic";
export const metadata = { title: "المسجّلين · لوحة المدير" };

/** Everyone with an account, a line each; `?open=<account>` opens one. */
export default async function SignupsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; open?: string }>;
}) {
  await requireAdmin();
  const [{ filter = "all", open }, { clients, signups, errors, clientsOf }] = await Promise.all([
    searchParams,
    adminSnapshot({ tickets: false }),
  ]);
  const everyone = signups ?? [];
  const waits = (s: (typeof everyone)[number]) =>
    s.verified && !s.team && !isAdminEmail(s.email) && !clientsOf(s.email).length;
  const waiting = everyone.filter(waits);
  const groups = {
    all: [...waiting, ...everyone.filter((s) => !waits(s))],
    waiting,
    team: everyone.filter((s) => s.team || isAdminEmail(s.email)),
    unconfirmed: everyone.filter((s) => !s.verified),
  };
  const active = filter in groups ? (filter as keyof typeof groups) : "all";
  const list = groups[active];
  const solutions = await solutionChoices();
  const choice = (c: AdminClient): ClientChoice => ({
    id: c.id,
    company: c.company,
    open: c.open,
    ads: reportForCustomers([c.id]) !== null,
    solutions: solutions.ofClient(c.id),
  });
  const choices = clients.map(choice);

  return (
    <>
      <div className="a-top">
        <PageHead title="المسجّلين" />
        {signups ? (
          <Filters
            base="/admin/signups"
            param="filter"
            active={active}
            items={[
              { key: "all", label: "الكل", count: groups.all.length },
              { key: "waiting", label: "مستنيين ربط", count: groups.waiting.length },
              { key: "team", label: "الفريق", count: groups.team.length },
              { key: "unconfirmed", label: "ما أكدوش الإيميل", count: groups.unconfirmed.length },
            ].filter((f) => f.count || f.key === "all" || f.key === active)}
          />
        ) : null}
      </div>
      <SourceErrors errors={errors} />
      {signups === null && !errors.length ? <SignupsSetup /> : null}

      {list.length ? (
        <div className="card a-people">
          {list.map((s) => (
            <SignupRow
              key={s.id}
              startOpen={s.id === open}
              clients={choices}
              person={{
                id: s.id,
                name: s.name || s.email.split("@")[0],
                email: s.email,
                verified: s.verified,
                team: s.team,
                admin: isAdminEmail(s.email),
                clients: s.clients,
                details: [
                  s.phone,
                  s.company,
                  `سجّل ${formatDate(s.created)}`,
                  s.lastSignIn ? `آخر دخول ${formatDate(s.lastSignIn)}` : "ما دخلش لسه",
                ].filter(Boolean),
                solutions:
                  s.verified && !isAdminEmail(s.email)
                    ? solutions.of({
                        id: s.id,
                        team: s.team,
                        customers: clientsOf(s.email).map((c) => ({
                          id: c.id,
                          whole: !c.accounts.find((a) => a.email === s.email.toLowerCase())?.access,
                        })),
                      })
                    : [],
                given: solutions.given(s.id),
                linked: clientsOf(s.email).map((c) => ({
                  client: choice(c),
                  access: c.accounts.find((a) => a.email === s.email.toLowerCase())?.access ?? null,
                })),
              }}
            />
          ))}
        </div>
      ) : signups ? (
        <Empty>مفيش حسابات هنا.</Empty>
      ) : null}
    </>
  );
}
