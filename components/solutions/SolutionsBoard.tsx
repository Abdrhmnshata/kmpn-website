"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Empty, Status } from "@/components/portal/Bits";
import type { Solution, SolutionStatus } from "@/lib/solutions/registry";

/** Every solution, grouped by state; filtered by team and by words. */

const STATUS: Record<SolutionStatus, { label: string; tone: string; note: string }> = {
  Live: { label: "شغّال", tone: "ok", note: "بنستخدمه دلوقتي" },
  Building: { label: "بيتبني", tone: "info", note: "لسه تحت الشغل" },
  "Built - not live": { label: "جاهز ومش شغّال", tone: "warn", note: "خلص، وفاضل خطوة عشان يتستخدم" },
  Paused: { label: "واقف", tone: "bad", note: "محتاج قرار: يرجع ولا يتلغي" },
  Idea: { label: "فكرة", tone: "off", note: "لسه مابدأناش" },
};
const ORDER: SolutionStatus[] = ["Live", "Building", "Built - not live", "Paused", "Idea"];

const TEAM: Record<string, string> = {
  Content: "المحتوى",
  "Media buying": "الميديا باينج",
  "Client Management": "إدارة العملاء",
  Shopify: "شوبيفاي",
  Sales: "المبيعات",
  "HR & Finance": "الموارد والمالية",
};
const VERTICALS: Record<string, string> = { "KMPN Digital": "ديجيتال", "KMPN Commerce": "كوميرس", "KMPN Studio": "ستوديو" };
const verticalsLabel = (v: string[]) =>
  v.length === Object.keys(VERTICALS).length ? "كل كامبين" : v.map((x) => VERTICALS[x] ?? x).join(" · ");

type ShareResult = { ok?: boolean; error?: string; message?: string };
export type Sharing = {
  action: (state: ShareResult, form: FormData) => Promise<ShareResult>;
  clients: { id: string; name: string }[];
  /** Solution id → the ids of the clients it is shared with. */
  shared: Record<string, string[]>;
  /** Solutions a client could open at all. */
  possible: string[];
};

const teamName = (t: string) => TEAM[t] ?? t;

/** Which clients open this solution in their portal. Nobody, until the director picks them. */
function Share({ solution, sharing }: { solution: Solution; sharing: Sharing }) {
  const [state, run, pending] = useActionState(sharing.action, {});
  const now = sharing.shared[solution.id] ?? [];
  const names = now.map((id) => sharing.clients.find((c) => c.id === id)?.name ?? "عميل مش في القايمة");
  if (!sharing.possible.includes(solution.id) && !now.length) return null;
  return (
    <details className="sl-share">
      <summary>
        {now.length ? (
          <>
            <b>مشترك مع العملاء:</b> {names.join("، ")}
          </>
        ) : (
          "للفريق بس · شاركه مع عميل"
        )}
      </summary>
      {/* The key puts the boxes back to what is saved after each change. */}
      <form action={run} key={now.join()}>
        <input type="hidden" name="solution" value={solution.id} />
        <p className="p-meta">
          العميل هيلاقيه في بوابته تحت «أدواتك».{" "}
          {solution.href?.startsWith("https://")
            ? "ده لينك خارجي بيفتح نفس الصفحة لأي عميل، فاتأكد إنها تنفعه وإنه يقدر يفتحها."
            : "هيشوف بيانات حسابه هو بس. في «أكواد فوري» يقدر كمان يعلّم الكود مدفوع، وده بيظهر للفريق على طول. لازم الحساب يكون مربوط بالعميل ده."}
        </p>
        <ul>
          {sharing.clients.map((c) => (
            <li key={c.id}>
              <label>
                <input type="checkbox" name="client" value={c.id} defaultChecked={now.includes(c.id)} />
                {c.name}
              </label>
            </li>
          ))}
        </ul>
        {state.error || state.message ? (
          <p role={state.error ? "alert" : "status"} className={state.error ? "p-notice p-notice-err" : "p-notice p-notice-ok"}>
            {state.error ?? state.message}
          </p>
        ) : null}
        <button type="submit" className="btn-primary p-small-btn" disabled={pending}>
          {pending ? "بيتحفظ…" : "احفظ المشاركة"}
        </button>
      </form>
    </details>
  );
}

export function SolutionsBoard({ solutions: all, sharing }: { solutions: Solution[]; sharing?: Sharing }) {
  // The "Portal" tag in Notion says what is on the portal; the rest is a click away.
  const [everything, setEverything] = useState(false);
  const live = all.filter((s) => s.onPortal);
  const solutions = everything || !live.length ? all : live;
  const [team, setTeam] = useState("");
  const [words, setWords] = useState("");
  const teams = [...new Set(solutions.flatMap((s) => s.teams))].sort((a, b) => teamName(a).localeCompare(teamName(b), "ar"));
  const q = words.trim().toLowerCase();
  const found = solutions.filter(
    (s) =>
      (!team || s.teams.includes(team)) &&
      (!q || [s.name, s.what, s.next, ...s.usedFor].some((v) => v.toLowerCase().includes(q))),
  );

  return (
    <>
      <div className="work-chips" role="group" aria-label="القايمة">
        <button type="button" className="work-chip" aria-pressed={solutions === live} disabled={!live.length} onClick={() => (setEverything(false), setTeam(""))}>
          على البورتال <span className="work-chip-count num">{live.length}</span>
        </button>
        <button type="button" className="work-chip" aria-pressed={solutions === all} onClick={() => (setEverything(true), setTeam(""))}>
          كل الحلول <span className="work-chip-count num">{all.length}</span>
        </button>
      </div>
      <div className="sl-filters">
        <div className="work-chips" role="group" aria-label="الفريق">
          {["", ...teams].map((t) => (
            <button key={t} type="button" className="work-chip" aria-pressed={team === t} onClick={() => setTeam(t)}>
              {t ? teamName(t) : "كل الفرق"}{" "}
              <span className="work-chip-count num">{t ? solutions.filter((s) => s.teams.includes(t)).length : solutions.length}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          className="sl-search"
          value={words}
          onChange={(e) => setWords(e.target.value)}
          placeholder="دوّر باسم الحل أو العميل"
          aria-label="دوّر في الحلول"
        />
      </div>

      {found.length ? (
        ORDER.map((status) => {
          const list = found.filter((s) => s.status === status);
          if (!list.length) return null;
          return (
            <section key={status} className="sl-group" aria-label={STATUS[status].label}>
              <header>
                <Status label={STATUS[status].label} tone={STATUS[status].tone} />
                <span className="p-meta">
                  <span className="num">{list.length}</span> · {STATUS[status].note}
                </span>
              </header>
              <ul>
                {list.map((s) => (
                  <li key={s.id}>
                    <div className="sl-row-main">
                      <h3>
                        <bdi>{s.name}</bdi>
                      </h3>
                      {s.what ? <p>{s.what}</p> : null}
                      {s.verticals.length ? <span className="sl-label">{verticalsLabel(s.verticals)}</span> : null}
                    </div>
                    <div className="sl-row-next">
                      {s.next ? (
                        <>
                          <span className="sl-label">الخطوة الجاية</span>
                          <p>{s.next}</p>
                        </>
                      ) : null}
                      {s.usedFor.length ? (
                        <p className="p-meta">
                          لـ <bdi>{s.usedFor.join(" · ")}</bdi>
                        </p>
                      ) : null}
                    </div>
                    <div className="sl-row-open">
                      {s.href?.startsWith("/") ? (
                        <Link href={s.href} prefetch={false} className="p-link">
                          افتح ←
                        </Link>
                      ) : s.href ? (
                        <a href={s.href} target="_blank" rel="noopener noreferrer" className="p-link">
                          افتح ↗
                        </a>
                      ) : null}
                    </div>
                    {sharing ? <Share solution={s} sharing={sharing} /> : null}
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      ) : (
        <Empty>مفيش حل بالمواصفات دي.</Empty>
      )}
    </>
  );
}
