"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Half an hour, and a moment more: the server counts the same half hour. */
const EVERY_MS = 30 * 60 * 1000 + 5_000;
/** After a read that failed, or one someone else was already running. */
const AGAIN_MS = 5 * 60 * 1000;

/**
 * Keeps the home's ad numbers within half an hour: when the ones shown are
 * older, it asks the server to read Meta again and brings the new ones in,
 * while the old ones stay on the page. Only while the page is being looked at.
 */
export function AdsRefresh({ slug, syncedAt, age, time }: { slug: string; syncedAt: string; age: number; time: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // The age comes from the server: this device's clock may be wrong.
    let due = Date.now() + Math.max(0, EVERY_MS - age);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let here = true;

    const wait = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible" && !running) timer = setTimeout(run, Math.max(0, due - Date.now()));
    };
    async function run() {
      running = true;
      setBusy(true);
      let ok = false;
      try {
        const res = await fetch("/api/portal/ads-refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug }),
        });
        ok = res.ok && (await res.json()).ok === true;
      } catch {
        // Offline, or the server did not answer: the numbers shown stay, with their time.
      }
      if (!here) return;
      running = false;
      setBusy(false);
      // New numbers come with a new `syncedAt`, which starts this over.
      due = Date.now() + AGAIN_MS;
      if (ok) router.refresh();
      wait();
    }

    wait();
    document.addEventListener("visibilitychange", wait);
    return () => {
      here = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wait);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new age without a new read changes nothing
  }, [slug, syncedAt, router]);

  return (
    <span className="home-ads-time" data-busy={busy || undefined} role="status">
      {busy ? "جارٍ تحديث الأرقام…" : <>آخر تحديث <bdi>{time}</bdi></>}
    </span>
  );
}
