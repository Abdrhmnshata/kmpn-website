"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** A click that never lands on a new page (an error, a download) stops counting after this. */
const GIVE_UP_MS = 15_000;

/**
 * Shows that a click was taken: a thin line over the page, which stays where
 * it is, a little dimmed, until the next one is ready (see the portal's
 * layout). Covers every link inside the shell.
 */
export function NavProgress() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const [going, setGoing] = useState(false);

  useEffect(() => setGoing(false), [path, query]);

  useEffect(() => {
    if (!going) return;
    const timer = setTimeout(() => setGoing(false), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [going]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(e.target instanceof Element)) return;
      const link = e.target.closest<HTMLAnchorElement>(".ps a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const to = new URL(link.href);
      if (to.origin !== location.origin || to.pathname.startsWith("/api/")) return;
      if (to.pathname !== location.pathname || to.search !== location.search) setGoing(true);
    };
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, []);

  return <span className="ps-progress" data-on={going || undefined} role="progressbar" aria-hidden={!going} aria-label="جارٍ فتح الصفحة" />;
}
