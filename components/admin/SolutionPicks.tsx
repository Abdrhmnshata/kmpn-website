"use client";

import { useState } from "react";
import { giveSolution } from "@/app/team/solutions/actions";

export type SolutionChoice = {
  id: string;
  label: string;
  /** Given to this account. */
  on: boolean;
  /** Its client has it already, for all of the client's accounts. */
  shared: boolean;
  /** Not Active in Notion: given, but nobody sees it yet. */
  off: boolean;
};

/** Why a tick does not say it all. `whole`: the account sees all of its client, so what is shared with it too. */
export function SolutionNotes({
  solutions,
  given,
  whole,
}: {
  solutions: SolutionChoice[];
  given: ReadonlySet<string>;
  whole: boolean;
}) {
  const shared = solutions.filter((s) => whole && s.shared && !given.has(s.id));
  const waiting = solutions.filter((s) => s.off && (given.has(s.id) || (whole && s.shared)));
  return (
    <>
      {shared.length ? <p className="p-meta">ظاهر له بالفعل لأنه مشترك مع كل حسابات العميل: {shared.map((s) => s.label).join("، ")}.</p> : null}
      {waiting.length ? <p className="p-meta">مش هيظهر لحد ما تاج Portal في نوشن يبقى Active: {waiting.map((s) => s.label).join("، ")}.</p> : null}
    </>
  );
}

/** The solutions one account has: a tick saves by itself. */
export function SolutionPicks({ account, solutions }: { account: string; solutions: SolutionChoice[] }) {
  const [on, setOn] = useState<ReadonlySet<string>>(() => new Set(solutions.filter((s) => s.on).map((s) => s.id)));
  const [saving, setSaving] = useState<string | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);

  async function toggle(id: string) {
    const to = !on.has(id);
    const flip = (value: boolean) =>
      setOn((was) => {
        const next = new Set(was);
        if (value) next.add(id);
        else next.delete(id);
        return next;
      });
    setSaving(id);
    setSaid(null);
    flip(to);
    const ok = await giveSolution(id, account, to).catch(() => false);
    if (!ok) flip(!to);
    setSaid(ok ? { ok, text: "اتحفظ." } : { ok, text: "ما اتحفظش، ورجّعناه زي ما كان. جرّب تاني." });
    setSaving(null);
  }

  return (
    <section className="a-person-solutions">
      <h3>الحلول اللي يشوفها</h3>
      <div className="a-checks" role="group" aria-label="الحلول اللي يشوفها">
        {solutions.map((s) => (
          <label key={s.id} className="a-pill">
            <input type="checkbox" checked={on.has(s.id)} disabled={saving !== null} onChange={() => void toggle(s.id)} />
            <span>
              <bdi>{s.label}</bdi>
            </span>
          </label>
        ))}
      </div>
      <SolutionNotes solutions={solutions} given={on} whole />
      <p role="status" className="p-meta">
        {said ? said.text : "بيتحفظ لوحده أول ما تعلّم."}
      </p>
    </section>
  );
}
