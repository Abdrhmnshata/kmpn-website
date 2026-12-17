"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { saveAccess, type AdminState } from "@/app/admin/actions";
import { Notice } from "@/components/portal/FormBits";
import type { AccountAccess } from "@/lib/portal/access";
import type { Section } from "@/lib/portal/layer";
import { sectionShort } from "@/lib/portal/nav";

/** One of the client's resources, as the director picks it (`key`: resourceKey in lib/portal/access.ts). */
type ResourceChoice = { key: string; name: string };

function toggled<T>(set: ReadonlySet<T>, value: T) {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

function Pill({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="a-pill">
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  );
}

/**
 * What one account sees of one client: «الكل», or only some sections and,
 * under the resources, only some of them. The same form links the account to
 * the client the first time, so it never sees more than it was given, not
 * even for a moment.
 */
export function AccessForm({
  email,
  client,
  access,
  linked,
  children,
}: {
  email: string;
  /** `open`: the client's own sections. An account gets some of these, never more. */
  client: { id: string; company: string; open: Section[]; ads: boolean };
  access: AccountAccess | null;
  linked: boolean;
  /** Links beside the button. */
  children?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState<AdminState, FormData>(saveAccess, {});
  const [some, setSome] = useState(access !== null);
  const [sections, setSections] = useState<ReadonlySet<Section>>(new Set(access?.sections ?? []));
  const [someResources, setSomeResources] = useState(Boolean(access?.resources));
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(access?.resources ?? []));

  return (
    <form
      className="a-sections"
      // Not action={…}: React empties a form after its action, and the choices must stay.
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData();
        form.set("client", client.id);
        form.set("email", email);
        form.set("scope", some ? "some" : "all");
        for (const s of sections) form.append("section", s);
        form.set("resources", someResources ? "some" : "all");
        for (const key of picked) form.append("resource", key);
        startTransition(() => action(form));
      }}
    >
      <div className="a-checks" role="group" aria-label={`اللي يشوفه من ${client.company}`}>
        <Pill label="الكل" checked={!some} onChange={() => setSome(false)} />
        {client.open.map((s) => (
          <Pill
            key={s}
            label={sectionShort(s, client.open)}
            checked={some && sections.has(s)}
            onChange={() => {
              // From «الكل», a section starts a list of its own.
              setSections(some ? toggled(sections, s) : new Set([s]));
              setSome(true);
            }}
          />
        ))}
      </div>

      {client.ads && some && sections.has("reports") && client.open.includes("reports") ? (
        <p className="p-meta">التقارير فيها أرقام الإعلانات والمبيعات، وبتظهر في الرئيسية.</p>
      ) : null}
      {some && sections.has("resources") && client.open.includes("resources") ? (
        <ResourcePicker
          client={client.id}
          picked={someResources ? picked : null}
          all={() => setSomeResources(false)}
          toggle={(key) => {
            setPicked(someResources ? toggled(picked, key) : new Set([key]));
            setSomeResources(true);
          }}
        />
      ) : null}

      <div className="a-inline">
        <button type="submit" disabled={pending} className="btn-primary p-submit" style={{ opacity: pending ? 0.7 : 1 }}>
          {pending ? "لحظة…" : linked ? "حفظ" : "اربط"}
        </button>
        {children}
      </div>
      <Notice error={state.error} message={state.ok ? state.message : undefined} />
    </form>
  );
}

/** The client's resources to tick, read when this opens; `picked` is null when the account sees them all. */
function ResourcePicker({
  client,
  picked,
  all,
  toggle,
}: {
  client: string;
  picked: ReadonlySet<string> | null;
  all: () => void;
  toggle: (key: string) => void;
}) {
  /** undefined while it is being read, null when it could not be. */
  const [list, setList] = useState<ResourceChoice[] | null | undefined>();
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/admin/resources?client=${client}`, { signal: stop.signal })
      .then(async (res) => (res.ok ? ((await res.json()) as { resources: ResourceChoice[] }).resources : null))
      .catch(() => null)
      .then((found) => {
        if (!stop.signal.aborted) setList(found);
      });
    return () => stop.abort();
  }, [client, attempt]);

  if (list === undefined) return <p className="p-meta">بنجيب الموارد…</p>;
  if (!list) {
    return (
      <p role="alert" className="p-meta">
        ماقدرناش نقرا الموارد من نوشن.{" "}
        <button
          type="button"
          className="p-link a-reset"
          onClick={() => {
            setList(undefined);
            setAttempt((n) => n + 1);
          }}
        >
          جرّب تاني
        </button>
      </p>
    );
  }

  const q = query.trim().toLowerCase();
  const shown = q ? list.filter((r) => r.name.toLowerCase().includes(q)) : list;
  return (
    <div className="a-resources">
      {list.length > 8 ? (
        <input
          type="search"
          className="field a-email"
          placeholder="دوّر على مورد"
          aria-label="دوّر على مورد"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
        />
      ) : null}
      <ul className="a-picks">
        {q ? null : (
          <li>
            <label>
              <input type="checkbox" checked={!picked} onChange={all} />
              <strong>كل الموارد</strong>
            </label>
          </li>
        )}
        {shown.map((r) => (
          <li key={r.key}>
            <label>
              <input type="checkbox" checked={Boolean(picked?.has(r.key))} onChange={() => toggle(r.key)} />
              <span>
                <bdi>{r.name || "بدون اسم"}</bdi>
              </span>
            </label>
          </li>
        ))}
        {q && !shown.length ? <li className="p-meta">مفيش مورد بالاسم ده.</li> : null}
      </ul>
      {picked ? (
        <p className="p-meta">
          <span className="num">{list.filter((r) => picked.has(r.key)).length}</span> من{" "}
          <span className="num">{list.length}</span> · أي مورد جديد لازم تختاره هنا.
        </p>
      ) : null}
    </div>
  );
}
