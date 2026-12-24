"use client";

import { useState } from "react";
import { myNetwork } from "@/app/admin/hr-more-actions";
import { CLOCK_METHOD } from "@/lib/hr/labels";
import type { Rules } from "@/lib/hr/rules";
import { In, Num, Pick } from "@/components/hr/Fields";

/** How a clock-in is checked, with buttons that take the office's network or place from where you are now. */
export function OfficeFields({ clock }: { clock: Rules["clock"] }) {
  const [method, setMethod] = useState<string>(clock.method);
  const [ips, setIps] = useState(clock.ips.join(" "));
  const [at, setAt] = useState({ lat: String(clock.lat ?? ""), lng: String(clock.lng ?? "") });
  const [note, setNote] = useState("");

  const here = () => {
    setNote("بنحدد موقعك…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setAt({ lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) });
        setNote(`اتحدد بدقة ${Math.round(p.coords.accuracy)} متر. احفظ الإعدادات.`);
      },
      () => setNote("المتصفح ما سمحش بالموقع."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };
  const network = async () => {
    const ip = await myNetwork().catch(() => "");
    if (!ip) return setNote("ماقدرناش نعرف الشبكة.");
    setIps((v) => (v.split(/\s+/).includes(ip) ? v : `${v} ${ip}`.trim()));
    setNote("شبكتك اتضافت. احفظ الإعدادات.");
  };

  return (
    <>
      <div className="h-fields">
        <Pick label="التحقق من المكان" name="method" value={method} onChange={(e) => setMethod(e.target.value)} options={Object.entries(CLOCK_METHOD)} />
        <div hidden={method !== "network"} className="h-field">
          <In label="شبكات المكتب (IP)" name="ips" dir="ltr" value={ips} onChange={(e) => setIps(e.target.value)} />
          <button type="button" className="p-link e-back" onClick={network}>
            ضيف الشبكة اللي أنا عليها
          </button>
        </div>
      </div>
      <div className="h-fields" hidden={method !== "place"}>
        <Num label="خط العرض" name="lat" value={at.lat} onChange={(e) => setAt({ ...at, lat: e.target.value })} />
        <Num label="خط الطول" name="lng" value={at.lng} onChange={(e) => setAt({ ...at, lng: e.target.value })} />
        <Num label="المسافة المسموحة (متر)" name="radius" defaultValue={clock.radius} />
        <button type="button" className="p-link e-back" onClick={here}>
          أنا في المكتب دلوقتي: خد موقعي
        </button>
      </div>
      {method === "network" ? <p className="p-meta">لو الـ IP بتاع النت بيتغيّر، الفريق مش هيعرف يسجّل لحد ما تحدّثه هنا. موقع المكتب أثبت.</p> : null}
      {method === "free" ? <p className="p-meta">أي حد يقدر يسجّل من أي مكان. ينفع للتجربة بس.</p> : null}
      {note ? (
        <p className="p-meta" role="status">
          {note}
        </p>
      ) : null}
    </>
  );
}
