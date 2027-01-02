"use client";

import { Children, useEffect, useRef, type ReactNode } from "react";
import { startStoryLoop } from "@/lib/story-loop";

const Arrow = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/**
 * Cards in one row that goes round without an end. Only the middle set is read out or reached with Tab.
 * `label` names the row, `item` one card, for screen readers.
 */
export function StoryLoop({ children, label = "قصص النجاح", item = "القصة", partners = false }: { children: ReactNode; label?: string; item?: string; partners?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => startStoryLoop(root.current!), []);
  const cards = Children.toArray(children);
  return (
    <div className={partners ? "p-loop p-loop-partners is-still" : "p-loop is-still"} ref={root}>
      <div className="p-loop-track" tabIndex={0} role="group" aria-label={label}>
        {[0, 1, 2].map((set) => (
          <ul key={set} className="p-loop-set" data-copy={set !== 1 || undefined} aria-hidden={set !== 1 || undefined}>
            {cards.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        ))}
      </div>
      <div className="p-loop-nav" hidden>
        <button type="button" className="p-loop-prev" data-go="-1" aria-label={`${item} ${partners ? "السابق" : "السابقة"}`}><Arrow d="m9 18 6-6-6-6" /></button>
        <button type="button" data-play="تشغيل الحركة" data-pause="إيقاف الحركة" aria-label="إيقاف الحركة">
          <svg className="p-loop-ii" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /></svg>
          <svg className="p-loop-go" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
        </button>
        <button type="button" className="p-loop-next" data-go="1" aria-label={`${item} ${partners ? "التالي" : "التالية"}`}><Arrow d="m15 18-6-6 6-6" /></button>
      </div>
    </div>
  );
}
