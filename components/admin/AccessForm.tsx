"use client";

import { Fragment, startTransition, useActionState, useEffect, useState } from "react";
import { saveAccess, type AdminState } from "@/app/admin/actions";
import { Notice } from "@/components/portal/FormBits";
import type { AccountAccess } from "@/lib/portal/access";
import { handedWith, type Section } from "@/lib/portal/layer";
import { sectionShort } from "@/lib/portal/nav";
import { SolutionNotes, type SolutionChoice } from "./SolutionPicks";

/** A resource or a deliverable of the client's, as the director picks it (`key`: lib/portal/access.ts). */
type Choice = { key: string; name: string; group?: string };
type Kind = "resources" | "deliverables";

const WORDS: Record<Kind, { one: string; many: string }> = {
  resources: { one: "مورد", many: "الموارد" },
  deliverables: { one: "تسليم", many: "التسليمات" },
};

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

/** All of a list, or only the ticked ones; a tick starts a list of its own. */
function usePicks(saved: string[] | null | undefined) {
  const [some, setSome] = useState(Boolean(saved));
  const [keys, setKeys] = useState<ReadonlySet<string>>(new Set(saved ?? []));
  return {
    picked: some ? keys : null,
    all: () => setSome(false),
    toggle: (key: string) => {
      setKeys(some ? toggled(keys, key) : new Set([key]));
      setSome(true);
    },
  };
}

/**
 * What one account sees of one client: «الكل», only some sections and,
 * under the resources and the deliverables, only some of them, or «ولا قسم»:
 * nothing but the solutions it is given. The same form links the account to
 * the client the first time, so it never sees more than it was given, not
 * even for a moment.
 */
export function AccessForm({
  email,
  client,
  access,
  linked,
  solutions,
  children,
}: {
  email: string;
  /** `open`: the client's own sections. An account gets some of these, never more. */
  client: { id: string; company: string; open: Section[]; ads: boolean; solutions: { label: string }[] };
  access: AccountAccess | null;
  linked: boolean;
  /** Given with the link, each on its own: «الكل» does not bring them. None once it is linked. */
  solutions: SolutionChoice[];
  /** Links beside the button. */
  children?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState<AdminState, FormData>(saveAccess, {});
  const [scope, setScope] = useState<"all" | "some" | "none">(!access ? "all" : access.sections.length ? "some" : "none");
  const some = scope === "some";
  const [sections, setSections] = useState<ReadonlySet<Section>>(new Set(access?.sections ?? []));
  const resources = usePicks(access?.resources);
  const deliverables = usePicks(access?.deliverables);
  const [given, setGiven] = useState<ReadonlySet<string>>(() => new Set(solutions.filter((s) => s.on).map((s) => s.id)));
  const chosen = (s: Section) => some && sections.has(s) && client.open.includes(s);
  /** The section the deliverables come with; picked one by one, they leave its reports out. */
  const carrier = handedWith(client.open);
  const noReports = carrier === "reports" && deliverables.picked !== null;

  return (
    <form
      className="a-sections"
      // Not action={…}: React empties a form after its action, and the choices must stay.
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData();
        form.set("client", client.id);
        form.set("email", email);
        form.set("scope", scope);
        for (const s of sections) form.append("section", s);
        form.set("resources", resources.picked ? "some" : "all");
        for (const key of resources.picked ?? []) form.append("resource", key);
        form.set("deliverables", deliverables.picked ? "some" : "all");
        for (const key of deliverables.picked ?? []) form.append("deliverable", key);
        for (const s of solutions) form.append(given.has(s.id) ? "give" : "keep", s.id);
        startTransition(() => action(form));
      }}
    >
      <div className="a-checks" role="group" aria-label={`اللي يشوفه من ${client.company}`}>
        <Pill label="الكل" checked={scope === "all"} onChange={() => setScope("all")} />
        {client.open.map((s) => (
          <Pill
            key={s}
            label={sectionShort(s, client.open)}
            checked={some && sections.has(s)}
            onChange={() => {
              // From «الكل» or «ولا قسم», a section starts a list of its own.
              setSections(some ? toggled(sections, s) : new Set([s]));
              setScope("some");
            }}
          />
        ))}
        {client.solutions.length || scope === "none" ? (
          <Pill label="ولا قسم" checked={scope === "none"} onChange={() => setScope("none")} />
        ) : null}
      </div>

      {scope === "none" ? (
        <p className="p-meta">
          مش هيشوف أي قسم. بوابته هتفتح على اللي تختاره له بس: {client.solutions.map((s) => s.label).join(" أو ")}.
        </p>
      ) : null}
      {client.ads && chosen("reports") && !noReports ? (
        <p className="p-meta">التقارير فيها أرقام الإعلانات والمبيعات، وبتظهر في الرئيسية.</p>
      ) : null}
      {chosen("resources") ? <Picker client={client.id} kind="resources" {...resources} /> : null}
      {chosen(carrier) ? (
        <Picker
          client={client.id}
          kind="deliverables"
          allLabel={carrier === "reports" ? "كل التسليمات والتقارير" : undefined}
          {...deliverables}
        />
      ) : null}

      {solutions.length ? (
        <>
          <h4>ويشوف كمان</h4>
          <div className="a-checks" role="group" aria-label={`الحلول اللي يشوفها من ${client.company}`}>
            {solutions.map((s) => (
              <Pill key={s.id} label={s.label} checked={given.has(s.id)} onChange={() => setGiven(toggled(given, s.id))} />
            ))}
          </div>
          <SolutionNotes solutions={solutions} given={given} whole={scope === "all"} />
        </>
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

/** The client's resources (or deliverables) to tick, read when this opens; `picked` is null when the account sees them all. */
function Picker({
  client,
  kind,
  allLabel,
  picked,
  all,
  toggle,
}: {
  client: string;
  kind: Kind;
  allLabel?: string;
  picked: ReadonlySet<string> | null;
  all: () => void;
  toggle: (key: string) => void;
}) {
  /** undefined while it is being read, null when it could not be. */
  const [list, setList] = useState<Choice[] | null | undefined>();
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const { one, many } = WORDS[kind];

  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/admin/choices?client=${client}`, { signal: stop.signal })
      .then(async (res) => (res.ok ? ((await res.json()) as Record<Kind, Choice[]>)[kind] : null))
      .catch(() => null)
      .then((found) => {
        if (!stop.signal.aborted) setList(found);
      });
    return () => stop.abort();
  }, [client, kind, attempt]);

  if (list === undefined) return <p className="p-meta">بنجيب {many}…</p>;
  if (!list) {
    return (
      <p role="alert" className="p-meta">
        ماقدرناش نقرا {many} من نوشن.{" "}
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
          placeholder={`دوّر على ${one}`}
          aria-label={`دوّر على ${one}`}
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
              <strong>{allLabel ?? `كل ${many}`}</strong>
            </label>
          </li>
        )}
        {shown.map((r, i) => (
          <Fragment key={r.key}>
            {r.group && r.group !== shown[i - 1]?.group ? <li className="p-meta">{r.group}</li> : null}
            <li>
              <label>
                <input type="checkbox" checked={Boolean(picked?.has(r.key))} onChange={() => toggle(r.key)} />
                <span>
                  <bdi>{r.name || "بدون اسم"}</bdi>
                </span>
              </label>
            </li>
          </Fragment>
        ))}
        {!list.length ? <li className="p-meta">مفيش {many} لسه.</li> : null}
        {q && !shown.length ? <li className="p-meta">مفيش {one} بالاسم ده.</li> : null}
      </ul>
      {picked ? (
        <p className="p-meta">
          <span className="num">{list.filter((r) => picked.has(r.key)).length}</span> من{" "}
          <span className="num">{list.length}</span> · أي {one} جديد لازم تختاره هنا.
        </p>
      ) : null}
    </div>
  );
}
