"use client";

import { useEffect, useRef, useState } from "react";
import { PERFORMANCE_URL } from "@/lib/performance/url";

/**
 * KMPN Performance's dashboard for one client, in place (lib/performance/pass.ts).
 * It is one page with its own tabs and dates, as tall as its content, so the
 * portal page does the scrolling. The two talk by messages, each only to the
 * other's own address:
 *   from the report: it needs a pass, its height, or to be back in view (a tab was opened)
 *   to the report:   the pass, and which part of it is on screen (its details panel opens there)
 */
export function PerformanceFrame({ client }: { client: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(720);

  useEffect(() => {
    const origin = new URL(PERFORMANCE_URL).origin;
    const send = (m: object) => ref.current?.contentWindow?.postMessage(m, origin);
    // The portal's bar stays over the page while it scrolls.
    const bar = () => document.querySelector(".ps-top")?.getBoundingClientRect().bottom ?? 0;
    const seen = () => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const from = Math.max(box.top, bar(), 0);
      send({ kmpn: "seen", top: Math.max(0, from - box.top), height: Math.min(window.innerHeight, box.bottom) - from });
    };
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(seen);
    };
    let asking = false;
    const onMessage = async (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== ref.current?.contentWindow) return;
      const m = e.data as { kmpn?: unknown; height?: unknown } | null;
      if (m?.kmpn === "height") {
        const h = Number(m.height);
        if (Number.isFinite(h) && h > 100 && h < 100_000) setHeight(h);
        later();
      } else if (m?.kmpn === "top") {
        const top = (ref.current?.getBoundingClientRect().top ?? 0) - bar() - 12;
        if (top < 0) window.scrollBy({ top, behavior: "smooth" });
      } else if (m?.kmpn === "pass" && !asking) {
        asking = true;
        const res = await fetch(`/api/performance/pass?client=${encodeURIComponent(client)}`, { method: "POST" }).catch(() => null);
        asking = false;
        if (res?.ok) send({ kmpn: "pass", pass: ((await res.json()) as { pass: string }).pass });
      }
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("message", onMessage);
      window.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
    };
  }, [client]);

  return (
    <iframe
      ref={ref}
      src={`${PERFORMANCE_URL}/embed`}
      title="تقرير الأداء"
      className="perf-frame"
      style={{ height }}
      allow="fullscreen"
      scrolling="no"
    />
  );
}
