"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CodeState } from "@/lib/fawry/codes";

/** What the team's and the client's pages of Fawry codes share. */

export const nf = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const day = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: "UTC", ...o });
  return (d: string) => f.format(new Date(`${d}T12:00:00Z`));
};
export const longDay = day({ weekday: "long", day: "numeric", month: "long" });
export const shortDay = day({ day: "numeric", month: "long" });
export const monthName = (m: string) => day({ month: "long", year: "numeric" })(`${m}-01`);
const moment = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: "Africa/Cairo", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
export const momentOf = (at: string) => moment.format(new Date(at));

export const TONE: Record<CodeState, string> = { Pending: "warn", Paid: "ok", Expired: "off" };

const REFRESH_MS = 30_000;

/** Reads the page again every half minute while someone is looking: the other side adds and pays codes through the day. */
export function useFresh(at: string) {
  const router = useRouter();
  const read = useRef(0);
  useEffect(() => {
    read.current = Date.now();
  }, [at]);
  useEffect(() => {
    const due = () => {
      if (document.hidden || Date.now() - read.current < REFRESH_MS) return;
      read.current = Date.now();
      router.refresh();
    };
    const timer = setInterval(due, 5_000);
    document.addEventListener("visibilitychange", due);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", due);
    };
  }, [router]);
}

export function Copy({ code, say, done, failed, className = "fw-btn" }: { code: string; say: string; done: string; failed: string; className?: string }) {
  const [said, setSaid] = useState<string | null>(null);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        const ok = await navigator.clipboard.writeText(code).then(
          () => true,
          () => false,
        );
        setSaid(ok ? done : failed);
        setTimeout(() => setSaid(null), 2000);
      }}
    >
      <span aria-live="polite">{said ?? say}</span>
    </button>
  );
}

/** The month and state pickers over a list of codes. */
export function Pickers({
  month,
  months,
  here,
  state,
  setState,
  labels,
}: {
  month: string;
  months: string[];
  /** The page's address; it may have a query of its own. */
  here: string;
  state: string;
  setState: (s: string) => void;
  labels: Record<CodeState, string>;
}) {
  const router = useRouter();
  return (
    <>
      <label className="cx-pick">
        <span>الشهر</span>
        <select value={month} onChange={(e) => router.push(`${here}${here.includes("?") ? "&" : "?"}month=${e.target.value}`, { scroll: false })}>
          {months.map((m) => (
            <option key={m} value={m}>
              {monthName(m)}
            </option>
          ))}
        </select>
      </label>
      <label className="cx-pick">
        <span>الحالة</span>
        <select value={state} onChange={(e) => setState(e.target.value)}>
          <option value="">الكل</option>
          {Object.entries(labels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
