"use client";

import Link from "next/link";
import { signOut } from "@/app/auth-actions";
import { useTheme } from "@/components/ThemeProvider";
import { Icon } from "@/components/portal/ShellIcons";
import "@/app/portal-shell.css";
import "./partners.css";

/** The client portal's frame (portal-shell.css) with the partner's own pages. */

export type ShellItem = { key: string; label: string; icon: React.ComponentProps<typeof Icon>["name"]; href: string };

export function PartnerShell({
  name,
  items,
  current,
  banner,
  account = false,
  children,
}: {
  name: string;
  /** The first one is the home page. */
  items: ShellItem[];
  current: string;
  banner?: React.ReactNode;
  /** The partner's own visit: shows the sign-out button. */
  account?: boolean;
  children: React.ReactNode;
}) {
  const { theme, toggle } = useTheme();
  const themeLabel = theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن";
  const home = items[0].href;
  const link = ({ key, label, icon, href }: ShellItem, phone: boolean) => (
    <Link
      key={key}
      href={href}
      prefetch={false}
      className={phone ? "ps-tab" : "ps-item"}
      data-current={key === current || undefined}
      aria-current={key === current ? "page" : undefined}
    >
      {phone ? (
        <Icon name={icon} />
      ) : (
        <span className="ps-ico">
          <Icon name={icon} />
        </span>
      )}
      <span className={phone ? undefined : "ps-lab"}>{label}</span>
    </Link>
  );

  return (
    <div className="page ps-page pt">
      <div className="ps">
        <aside className="ps-rail">
          <Link href={home} className="ps-logo" aria-label="بوابة شركاء كامبين">
            <span className="logo-mask" />
          </Link>
          <nav className="ps-items" aria-label="بوابة الشركاء">
            {items.map((i) => link(i, false))}
          </nav>
        </aside>
        <div className="ps-main">
          <header className="ps-top">
            <Link href={home} className="ps-top-logo logo-mask" aria-label="بوابة شركاء كامبين" />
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
        <nav className="ps-tabbar" aria-label="بوابة الشركاء" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
          {items.map((i) => link(i, true))}
        </nav>
      </div>
    </div>
  );
}
