import { change, fmt } from "@/lib/creative/verdict";

/** Change against the period before; `better` is the direction that is good (0: neither). */
export function Delta({ now, before, better }: { now: number | null; before: number | null; better: 1 | -1 | 0 }) {
  const c = change(now, before);
  if (c === null || !Number.isFinite(c)) return null;
  const tone = better === 0 || Math.abs(c) < 0.005 ? "" : c * better > 0 ? "is-up" : "is-down";
  return (
    <bdi className={`cx-delta num ${tone}`} dir="ltr">
      {fmt.change(c)}
    </bdi>
  );
}
