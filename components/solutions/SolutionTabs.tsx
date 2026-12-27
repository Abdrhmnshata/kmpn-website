"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type TabLink = { href: string; label: string; off?: boolean; manage?: boolean };

/** The solutions as tabs; the open one is the page under them. */
export function SolutionTabs({ tabs }: { tabs: TabLink[] }) {
  const path = usePathname();
  return (
    <nav className="sl-tabs" aria-label="حلول كامبين">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          prefetch={false}
          className={t.manage ? "sl-tab sl-tab-manage" : "sl-tab"}
          aria-current={path === t.href || path.startsWith(`${t.href}/`) ? "page" : undefined}
        >
          <bdi>{t.label}</bdi>
          {t.off ? <small>مش مفعّل للفريق</small> : null}
        </Link>
      ))}
    </nav>
  );
}
