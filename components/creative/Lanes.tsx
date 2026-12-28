import { Status } from "@/components/portal/Bits";
import type { Creative } from "@/lib/creative/report";
import { VERDICT, fmt, type Verdict } from "@/lib/creative/verdict";

const LANES: Verdict[] = ["stop", "tired", "scale", "winner"];

/** What to do now: the creatives that are on, by verdict. */
export function Lanes({
  creatives,
  coverOf,
  isOn,
  onPick,
}: {
  creatives: Creative[];
  coverOf: (c: Creative) => React.ReactNode;
  isOn: (v: Verdict) => boolean;
  onPick: (v: Verdict, on: boolean) => void;
}) {
  const spent = creatives.reduce((n, c) => n + c.now.spend, 0);
  return (
    <section className="cx-block" aria-labelledby="cx-do">
      <div className="cx-block-head">
        <h2 id="cx-do">المطلوب دلوقتي</h2>
        <span className="p-meta">الكرييتيفز النشطة بس. دوس على أي قرار تشوف اللي فيه.</span>
      </div>
      <div className="cx-lanes">
        {LANES.map((v) => {
          const all = creatives.filter((c) => c.verdict === v && c.active);
          const sum = all.reduce((n, c) => n + c.now.spend, 0);
          const on = isOn(v);
          return (
            <button
              key={v}
              type="button"
              className={`card cx-lane is-${VERDICT[v].tone}`}
              aria-pressed={on}
              disabled={!all.length}
              onClick={() => onPick(v, !on)}
            >
              <span className="cx-lane-head">
                <Status label={VERDICT[v].label} tone={VERDICT[v].tone} />
                <b className="num">{all.length}</b>
              </span>
              <span className="cx-lane-thumbs">
                {all.slice(0, 4).map((c) => (
                  <span key={c.key}>{coverOf(c)}</span>
                ))}
              </span>
              <span className="cx-lane-sum">
                {all.length ? (
                  <>
                    <span className="num">{fmt.pct(spent ? sum / spent : 0)}</span> من الإنفاق
                  </>
                ) : (
                  "مفيش حاجة هنا"
                )}
              </span>
              <span className="cx-lane-rule">{VERDICT[v].rule}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
