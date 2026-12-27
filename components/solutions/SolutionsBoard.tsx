"use client";

import Link from "next/link";
import { useState } from "react";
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
const teamName = (t: string) => TEAM[t] ?? t;

export function SolutionsBoard({ solutions }: { solutions: Solution[] }) {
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
