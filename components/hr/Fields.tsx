/** Plain labelled fields for the HR forms, usable from server pages. */

export function L({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={wide ? "h-field h-field-wide" : "h-field"}>
      <span>{label}</span>
      {children}
    </label>
  );
}

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "className"> & { label: string; wide?: boolean };
export function In({ label, wide, ...input }: InputProps) {
  return (
    <L label={label} wide={wide}>
      <input className="field" {...input} />
    </L>
  );
}

/** A number typed left to right. */
export const Num = (props: InputProps) => <In inputMode="decimal" dir="ltr" autoComplete="off" {...props} />;

export function Pick({
  label,
  options,
  empty,
  ...select
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: readonly (readonly [string, string])[]; empty?: string }) {
  return (
    <L label={label}>
      <select className="field" {...select}>
        {empty !== undefined ? <option value="">{empty}</option> : null}
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </L>
  );
}

export function Check({ name, label, on }: { name: string; label: string; on?: boolean }) {
  return (
    <label className="a-check">
      <input type="checkbox" name={name} value="1" defaultChecked={on} />
      <span>{label}</span>
    </label>
  );
}

export const FileIn = ({ label, required }: { label: string; required?: boolean }) => (
  <In label={label} name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required={required} />
);

/** A card with a heading. */
export function Card({ title, note, children }: { title: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card p-card">
      <div className="p-card-head">
        <h2 className="e-h2">{title}</h2>
        {note ? <span className="p-meta">{note}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** Something that opens to a form. */
export function Fold({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="card p-card h-add" open={open}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}

/** A small link that opens to a second, sure step. */
export function Sure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="h-undo">
      <summary className="p-link">{label}</summary>
      {children}
    </details>
  );
}

/** Shown on every page that needs 0004_hr_phases.sql until it has been run. */
export function NeedsMore() {
  return (
    <div className="p-banner">
      <strong>الجزء ده لسه مش شغّال.</strong> شغّل <code dir="ltr">supabase/migrations/0004_hr_phases.sql</code> مرة واحدة في Supabase SQL
      Editor، وحدّث الصفحة.
    </div>
  );
}

/** Any table that may be wider than the screen. */
export function Table({ head, rows, foot }: { head: string[]; rows: React.ReactNode[][]; foot?: React.ReactNode[] }) {
  return (
    <div className="hx-scroll">
      <table className="hx-table">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot ? (
          <tfoot>
            <tr>
              {foot.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
