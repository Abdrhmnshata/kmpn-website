"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { signOut } from "@/app/auth-actions";
import { useTheme } from "@/components/ThemeProvider";
import { Icon } from "./ShellIcons";
import "@/app/portal-shell.css";
import "@/app/doors.css";

/** The two pages a new account has: the doors and its own details. */
const ACCOUNT = "/portal/account";

/**
 * The portal's shell for an account with no place in it yet: a bar, and none
 * of the clients' menu. Their other pages lead back to the doors.
 * `viewer`: the director's preview, without the account and the way out.
 */
export function DoorsShell({ children, viewer = false, banner }: { children: React.ReactNode; viewer?: boolean; banner?: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { theme, toggle } = useTheme();
  const account = path === ACCOUNT;
  const lost = !viewer && !account && path !== "/portal";
  useEffect(() => {
    if (lost) router.replace("/portal");
  }, [lost, router]);
  const themeLabel = theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن";
  return (
    <div className="dr-shell">
      <header className="dr-bar">
        <Link href={viewer ? "/" : "/portal"} className="logo-mask dr-bar-logo" aria-label="كامبين" />
        <span className="dr-bar-gap" />
        <Link href="/" className="ps-btn" aria-label="موقع كامبين" title="موقع كامبين">
          <Icon name="site" size={18} />
          <span className="dr-bar-text">موقع كامبين</span>
        </Link>
        <button type="button" className="ps-btn ps-icon-btn" onClick={toggle} aria-label={themeLabel} title={themeLabel}>
          <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
        </button>
        {viewer ? null : (
          <>
            <Link href={account ? "/portal" : ACCOUNT} className="ps-btn" aria-label={account ? "الأبواب" : "حسابي"} title={account ? "الأبواب" : "حسابي"}>
              <Icon name={account ? "home" : "account"} size={18} />
              <span className="dr-bar-text">{account ? "الأبواب" : "حسابي"}</span>
            </Link>
            <form action={signOut}>
              <button type="submit" className="ps-btn" aria-label="خروج" title="خروج">
                <Icon name="exit" size={18} />
                <span className="dr-bar-text">خروج</span>
              </button>
            </form>
          </>
        )}
      </header>
      {banner}
      <main className={account ? "dr-main container portal" : "dr-main"}>{lost ? null : children}</main>
    </div>
  );
}
