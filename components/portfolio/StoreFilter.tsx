"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

export type StoreTab = { key: string; label: string; total: string };
export type StoreFacet = {
  key: string;
  /** The switch button: "حسب الصناعة". */
  label: string;
  /** The first tab, which shows every store: "كل الصناعات". */
  all: string;
  tabs: StoreTab[];
};
export type StoreItem = { id: string; values: Record<string, string | null>; node: ReactNode };

/**
 * The stores with tabs by industry or by country, one at a time, as on
 * commerce.kmpn.agency/portfolio. It opens on all stores in their own order.
 * The cards are rendered on the server and passed in.
 */
export function StoreFilter({
  facets,
  items,
  total,
}: {
  facets: StoreFacet[];
  items: StoreItem[];
  /** "32 متجرًا": the count shown for the "all" tab. */
  total: string;
}) {
  const [by, setBy] = useState(facets[0].key);
  const [value, setValue] = useState<string | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const tabsRow = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [stuck, setStuck] = useState(false);
  const picked = useRef(false);

  const facet = facets.find((f) => f.key === by)!;
  const tabs = [{ key: null as string | null, label: facet.all, total }, ...facet.tabs];
  const current = tabs.find((t) => t.key === value) ?? tabs[0];
  const list = value ? items.filter((i) => i.values[by] === value) : items;

  /** On phones only the tabs row sticks; on wider screens the whole bar does. */
  const stickyEl = () => {
    const row = tabsRow.current?.parentElement;
    return row && getComputedStyle(row).position === "sticky" ? row : bar.current;
  };

  // While it is stuck under the header, the bar needs a background above it.
  useEffect(() => {
    const onScroll = () => {
      const el = stickyEl();
      if (el) setStuck(el.getBoundingClientRect().top <= parseFloat(getComputedStyle(el).top) + 1);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!picked.current) return;
    const row = tabsRow.current;
    const tab = row?.querySelector('[aria-pressed="true"]');
    if (row && tab) {
      const t = tab.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      row.scrollLeft += t.left + t.width / 2 - r.left - r.width / 2;
    }
    // Picked from further down the list: go back to the first card of the new result.
    const el = stickyEl();
    if (el && title.current) {
      const y = title.current.getBoundingClientRect().top - el.getBoundingClientRect().bottom;
      if (y < 0) window.scrollBy({ top: y - 20, behavior: "instant" });
    }
  }, [by, value]);

  const pick = (nextBy: string, nextValue: string | null) => {
    picked.current = true;
    setBy(nextBy);
    setValue(nextValue);
  };

  return (
    <div className="store-fil-root" data-stuck={stuck}>
      <div className="store-fil" ref={bar}>
        <div className="store-fil-by" role="group" aria-label="تصفية المتاجر">
          {facets.map((f) => (
            <button key={f.key} type="button" aria-pressed={f.key === by} onClick={() => pick(f.key, null)}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="store-fil-nav">
          <div className="store-fil-tabs" role="group" aria-label={facet.label} ref={tabsRow}>
            {tabs.map((t) => (
              <button
                key={t.key ?? "all"}
                type="button"
                aria-pressed={t.key === value}
                onClick={() => pick(by, t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <h2 className="store-fil-title" aria-live="polite" ref={title}>
        <span>{current.label}</span> <small>{current.total}</small>
      </h2>

      <section className="work-grid">
        {list.map((i) => (
          <Fragment key={i.id}>{i.node}</Fragment>
        ))}
      </section>
    </div>
  );
}
