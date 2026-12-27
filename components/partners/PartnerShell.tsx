"use client";

import Link from "next/link";
import { signOut } from "@/app/auth-actions";
import { useTheme } from "@/components/ThemeProvider";
import { Icon } from "@/components/portal/ShellIcons";
import { SECTION_LABEL } from "@/lib/partners/labels";
import type { Section } from "@/lib/partners/types";
import "@/app/portal-shell.css";
import "./partners.css";

/** The client portal's frame (portal-shell.css) with the partner's own pages. */

const ICON: Record<Section, React.ComponentProps<typeof Icon>["name"]> = {
  overview: "home",
  clients: "projects",
  referrals: "finance",
  portfolio: "deliverables",
  meetings: "meetings",
};

export function PartnerShell({
  name,
  sections,
  current,
  hrefs,
  banner,
  account = false,
  children,
}: {
  name: string;
  sections: Section[];
  current: Section;
  hrefs: Record<Section, string>;
  banner?: React.ReactNode;
  /** The partner's own visit: shows the sign-out button. */
  account?: boolean;
  children: React.ReactNode;
}) {
  const { theme, toggle } = useTheme();
  const themeLabel = theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن";
  const link = (s: Section, phone: boolean) => (
    <Link
      key={s}
      href={hrefs[s]}
      prefetch={false}
      className={phone ? "ps-tab" : "ps-item"}
      data-current={s === current || undefined}
      aria-current={s === current ? "page" : undefined}
    >
      {phone ? (
        <Icon name={ICON[s]} />
      ) : (
        <span className="ps-ico">
          <Icon name={ICON[s]} />
        </span>
      )}
      <span className={phone ? undefined : "ps-lab"}>{SECTION_LABEL[s]}</span>
    </Link>
  );

  return (
    <div className="page ps-page pt">
      <div className="ps">
        <aside className="ps-rail">
          <Link href={hrefs.overview} className="ps-logo" aria-label="بوابة شركاء كامبين">
            <span className="logo-mask" />
          </Link>
          <nav className="ps-items" aria-label="بوابة الشركاء">
            {sections.map((s) => link(s, false))}
          </nav>
        </aside>
        <div className="ps-main">
          <header className="ps-top">
            <Link href={hrefs.overview} className="ps-top-logo logo-mask" aria-label="بوابة شركاء كامبين" />
            <p className="pt-who">
              كامبين <span aria-hidden="true">×</span> <strong>{name}</strong>
            </p>
            <div className="ps-actions">
              <button type="button" className="ps-btn ps-icon-btn" onClick={toggle} aria-label={themeLabel} title={themeLabel}>
                <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
              </button>
              {account ? (
                <form action={signOut}>
                  <button type="submit" className="ps-btn ps-exit pt-exit" title="تسجيل الخروج" aria-label="تسجيل الخروج">
                    <Icon name="exit" size={18} />
                    <span>تسجيل الخروج</span>
                  </button>
                </form>
              ) : null}
            </div>
          </header>
          <main className="ps-content">
            {banner}
            <div className="container portal portal-wide">
              <div className="portal-main">{children}</div>
            </div>
          </main>
        </div>
        <nav className="ps-tabbar" aria-label="بوابة الشركاء" style={{ gridTemplateColumns: `repeat(${sections.length}, minmax(0, 1fr))` }}>
          {sections.map((s) => link(s, true))}
        </nav>
      </div>
    </div>
  );
}
