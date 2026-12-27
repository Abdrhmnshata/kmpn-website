"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatAgo } from "@/lib/portal/format";
import type { BellNotice } from "@/lib/portal/notices";
import { Icon } from "./ShellIcons";

/** While the page stays open, asked again this often, and on coming back to it. */
const FRESH_MS = 5 * 60_000;
const API = "/api/portal/notices";

const ICON = {
  fawry: "tools",
  resources: "resources",
  deliverables: "deliverables",
  meetings: "meetings",
  invoices: "finance",
  support: "support",
} as const;

/**
 * The client's notices, in the top bar. Opening it marks them seen; the dots
 * of the new ones stay until it is closed. `given`: the list itself, for KMPN
 * looking at a client's portal, where nothing is asked for or marked.
 */
export function Bell({ given, path, linkFor }: { given?: BellNotice[]; path: string; linkFor: (href: string) => string }) {
  const [loaded, setLoaded] = useState<BellNotice[] | "failed" | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const askedAt = useRef(0);
  const live = !given;

  const load = useCallback(async () => {
    askedAt.current = Date.now();
    try {
      const res = await fetch(API, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setLoaded(((await res.json()) as { notices: BellNotice[] }).notices);
    } catch {
      // What was there is still true enough; only an empty bell says it failed.
      setLoaded((now) => (Array.isArray(now) ? now : "failed"));
    }
  }, []);

  useEffect(() => {
    if (!live) return;
    const again = () => {
      if (document.visibilityState === "visible" && Date.now() - askedAt.current >= FRESH_MS) void load();
    };
    void load();
    const timer = setInterval(again, 60_000);
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [live, load]);

  useEffect(() => setOpen(false), [path]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const shown = given ?? loaded;
  const list = Array.isArray(shown) ? shown : [];
  const fresh = list.filter((n) => n.unread);

  // Closed again: what was seen is no longer new.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) setLoaded((now) => (Array.isArray(now) ? now.map((n) => ({ ...n, unread: false })) : now));
    wasOpen.current = open;
  }, [open]);

  const toggle = () => {
    if (!open && live) {
      if (shown === "failed") void load();
      if (fresh.length) {
        fetch(API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: fresh.map((n) => n.id) }),
          keepalive: true,
        }).catch(() => {});
      }
    }
    setOpen(!open);
  };

  return (
    <div className="ps-bell" ref={box}>
      <button
        ref={button}
        type="button"
        className="ps-btn ps-icon-btn"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="ps-notices"
        aria-label={fresh.length ? `الإشعارات، ${fresh.length} جديد` : "الإشعارات"}
        title="الإشعارات"
      >
        <Icon name="bell" size={18} />
        {fresh.length && !open ? <span className="ps-bell-count">{fresh.length > 9 ? "+9" : fresh.length}</span> : null}
      </button>
      <section id="ps-notices" className="ps-notices" hidden={!open} aria-label="الإشعارات">
        <h2>الإشعارات</h2>
        {list.length ? (
          <ul>
            {list.map((n) => (
              <li key={n.id}>
                <Link href={linkFor(n.href)} prefetch={false} className="ps-notice" data-new={n.unread || undefined} onClick={() => setOpen(false)}>
                  <span className="ps-notice-ico">
                    <Icon name={ICON[n.kind]} size={18} />
                  </span>
                  <span className="ps-notice-body">
                    <strong>{n.title}</strong>
                    {n.text ? <span>{n.text}</span> : null}
                    {n.at ? <small suppressHydrationWarning>{formatAgo(n.at)}</small> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>{shown === "failed" ? "تعذّر تحميل الإشعارات. حاول مرة أخرى بعد قليل." : shown === null ? "جارٍ التحميل…" : "لا توجد إشعارات الآن."}</p>
        )}
      </section>
    </div>
  );
}
