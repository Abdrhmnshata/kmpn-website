"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; exact?: boolean; count?: number };

const mine = (more: boolean, clocks: boolean): Item[] => [
  { href: "/team/hr", label: more ? "الرئيسية" : "إجازاتي", exact: true },
  { href: "/team/hr/requests", label: "طلباتي" },
  ...(clocks ? [{ href: "/team/hr/attendance", label: "حضوري" }] : []),
  ...(more ? [{ href: "/team/hr/pay", label: "مرتبي" }] : []),
  { href: "/team/hr/me", label: "ملفي" },
];

/** The team's HR menu: a side list on wide screens, chips above the page on phones. */
export function HrNav({
  manager,
  accountant,
  waiting,
  more,
  clocks,
}: {
  manager: boolean;
  accountant: boolean;
  waiting: number;
  /** Whether the later phases' tables are there. */
  more: boolean;
  /** Whether I clock in. */
  clocks: boolean;
}) {
  const path = usePathname();
  const link = (i: Item) => {
    const current = i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`);
    return (
      <Link key={i.href} href={i.href} aria-current={current ? "page" : undefined}>
        {i.label}
        {i.count ? <span className="e-count num">{i.count}</span> : null}
      </Link>
    );
  };
  return (
    <nav className="portal-nav" aria-label="الموارد البشرية">
      {manager ? (
        <>
          {link({ href: "/team/hr/manage", label: "الفريق النهارده", exact: true })}
          {link({ href: "/team/hr/manage/requests", label: "طلبات الفريق", count: waiting })}
          {link({ href: "/team/hr/manage/calendar", label: "التقويم" })}
          {link({ href: "/team/hr/manage/people", label: "فريقي" })}
        </>
      ) : null}
      {accountant ? link({ href: "/team/hr/payroll", label: "المرتبات" }) : null}
      {manager || accountant ? <span className="e-nav-title">حسابي أنا</span> : null}
      {mine(more, clocks).map(link)}
    </nav>
  );
}
