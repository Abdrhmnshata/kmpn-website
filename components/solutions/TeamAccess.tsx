"use client";

import { useState } from "react";
import { Empty } from "@/components/portal/Bits";

export type Access = {
  members: { id: string; name: string; email: string }[];
  tabs: { id: string; label: string; off: boolean }[];
  /** "solution member" for each thing given. */
  given: string[];
  set: (solution: string, member: string, on: boolean) => Promise<boolean>;
};

/** Who on the team sees which solution: a tick saves by itself. */
export function TeamAccess({ access }: { access: Access }) {
  const [given, setGiven] = useState(() => new Set(access.given));
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function toggle(solution: string, member: string) {
    const key = `${solution} ${member}`;
    const on = !given.has(key);
    const flip = (to: boolean) =>
      setGiven((g) => {
        const next = new Set(g);
        if (to) next.add(key);
        else next.delete(key);
        return next;
      });
    setSaving(key);
    setFailed(false);
    flip(on);
    const ok = await access.set(solution, member, on).catch(() => false);
    if (!ok) {
      flip(!on);
      setFailed(true);
    }
    setSaving(null);
  }

  if (!access.members.length) {
    return <Empty>لسه مفيش حد متعلّم إنه من فريق كامبين. علّمهم من «المسجّلين» في لوحة المدير، ويظهروا هنا.</Empty>;
  }
  return (
    <>
      {failed ? (
        <p role="alert" className="p-notice p-notice-err">
          ما اتحفظش، ورجّعناه زي ما كان. جرّب تاني.
        </p>
      ) : null}
      <div className="sl-scroll">
        <table className="sl-access">
          <thead>
            <tr>
              <th scope="col">الفريق</th>
              {access.tabs.map((t) => (
                <th key={t.id} scope="col">
                  <bdi>{t.label}</bdi>
                  {t.off ? <small>مش Active في نوشن</small> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {access.members.map((m) => (
              <tr key={m.id}>
                <th scope="row">
                  {m.name || m.email}
                  {m.name ? <small dir="ltr">{m.email}</small> : null}
                </th>
                {access.tabs.map((t) => {
                  const key = `${t.id} ${m.id}`;
                  return (
                    <td key={t.id}>
                      <label>
                        <input
                          type="checkbox"
                          checked={given.has(key)}
                          disabled={saving !== null}
                          onChange={() => void toggle(t.id, m.id)}
                          aria-label={`${m.name || m.email}: ${t.label}`}
                        />
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
