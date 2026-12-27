"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A page's tabs on one line. On a phone the line scrolls, so the tab that is
 * open (`current`) is brought into view: a link from another page can open
 * one that starts off the screen.
 */
export function TabStrip({ label, current, children }: { label: string; current?: string; children: ReactNode }) {
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    const line = strip.current;
    const tab = line?.querySelector('[aria-current="page"]');
    if (!line || !tab) return;
    const l = line.getBoundingClientRect();
    const t = tab.getBoundingClientRect();
    line.scrollBy({ left: t.left + t.width / 2 - (l.left + l.width / 2) });
  }, [current]);
  return (
    <nav ref={strip} className="dl-tabs" aria-label={label}>
      {children}
    </nav>
  );
}
