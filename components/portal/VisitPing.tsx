"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/** A tab the client comes back to after this long counts as seen again. */
const AGAIN_MS = 5 * 60 * 1000;

/** What only the browser knows: Chrome hides the phone's model and Windows' version from the server. */
type Hints = { model?: string; platformVersion?: string };
type UAData = { getHighEntropyValues?: (names: string[]) => Promise<Hints> };

async function deviceHints(): Promise<Hints> {
  const ua = (navigator as Navigator & { userAgentData?: UAData }).userAgentData;
  return (await ua?.getHighEntropyValues?.(["model", "platformVersion"]).catch(() => ({}))) ?? {};
}

/**
 * Tells the activity log (/admin/activity, /team/activity) that the client
 * opened a portal page. It sits in the client's own layout only, so KMPN
 * viewing a client's portal is never counted as the client. Runs after the
 * page shows; a failure is silent.
 */
export function VisitPing() {
  const path = usePathname();
  const sentAt = useRef(0);

  useEffect(() => {
    const send = async () => {
      sentAt.current = Date.now();
      const { model, platformVersion } = await deviceHints();
      fetch("/api/portal/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // An iPad says it is a Mac; only its touch screen gives it away.
        body: JSON.stringify({ path, model, platformVersion, touch: navigator.maxTouchPoints > 1 }),
        keepalive: true,
      }).catch(() => {});
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - sentAt.current > AGAIN_MS) void send();
    };
    // A page opened in the background counts once it is looked at.
    if (document.visibilityState === "visible") void send();
    else sentAt.current = 0;
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [path]);

  return null;
}
