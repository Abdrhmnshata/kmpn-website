"use client";

import { startTransition, useActionState, useState } from "react";
import { clockNow } from "@/app/team/hr/more-actions";
import { Notice } from "@/components/portal/FormBits";
import { flash } from "@/components/hr/Flash";
import type { ActState } from "@/lib/hr/form";

/** Clocking in and out. The time is the server's; the place is asked for only when the office is checked by place. */
export function ClockCard({ inAt, outAt, place }: { inAt: string; outAt: string; place: boolean }) {
  const [state, run, pending] = useActionState<ActState, FormData>(async (prev, data) => {
    const next = await clockNow(prev, data);
    if (next.message) flash(next.message);
    return next;
  }, {});
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState<string>();
  const busy = pending || finding;
  const out = Boolean(inAt);

  const send = (at?: GeolocationCoordinates) => {
    const data = new FormData();
    data.set("dir", out ? "out" : "in");
    if (at) {
      data.set("lat", String(at.latitude));
      data.set("lng", String(at.longitude));
    }
    startTransition(() => run(data));
  };
  const press = () => {
    setError(undefined);
    if (!place) return send();
    if (!navigator.geolocation) return setError("المتصفح ده مش بيعرف الموقع. جرّب من الموبايل.");
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setFinding(false);
        send(p.coords);
      },
      () => {
        setFinding(false);
        setError("اسمح للمتصفح يعرف موقعك وجرّب تاني. الموقع بيتقارن بالمكتب ومش بيتسجّل.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <section className="card p-card hx-clock">
      <div>
        <strong>{!inAt ? "لسه ما سجّلتش حضور" : outAt ? `النهارده من ${inAt} لحد ${outAt}` : `حضرت ${inAt}`}</strong>
        <span className="p-meta">{outAt ? "لو رجعت تشتغل، سجّل الانصراف تاني وآخر وقت هو اللي بيتحسب." : "الوقت بتوقيت القاهرة"}</span>
      </div>
      <button type="button" disabled={busy} onClick={press} className={`${outAt ? "btn-outline" : "btn-primary"} p-submit h-btn`}>
        {busy ? "لحظة…" : out ? "سجّل انصراف" : "سجّل حضور"}
      </button>
      <Notice error={error ?? state.error} />
    </section>
  );
}
