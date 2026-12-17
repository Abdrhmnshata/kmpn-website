"use client";

import { useEffect, useRef, useState } from "react";

export type Shot = { src: string; w: number; h: number; caption: string };

function Chevron({ back }: { back?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* The page reads right to left, so "next" points left. */}
      <path d={back ? "M9 5l7 7-7 7" : "M15 5l-7 7 7 7"} />
    </svg>
  );
}

/** A strip of designs to swipe through. Each one opens at full size. */
export function Gallery({ shots }: { shots: Shot[] }) {
  const rail = useRef<HTMLUListElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<number | null>(null);

  const scroll = (forward: boolean) => {
    const el = rail.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      left: (forward ? -1 : 1) * el.clientWidth * 0.8,
      behavior: still ? "auto" : "smooth",
    });
  };

  const move = (by: number) =>
    setOpen((i) => (i === null ? i : (i + by + shots.length) % shots.length));

  useEffect(() => {
    if (open !== null && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  const shot = open === null ? null : shots[open];

  return (
    <>
      <div className="sx-rail-top">
        <h2>المعرض</h2>
        <div className="sx-arrows">
          <button type="button" onClick={() => scroll(false)} aria-label="التصميمات السابقة">
            <Chevron back />
          </button>
          <button type="button" onClick={() => scroll(true)} aria-label="التصميمات التالية">
            <Chevron />
          </button>
        </div>
      </div>

      <ul ref={rail} className="sx-rail">
        {shots.map((s, i) => (
          <li key={s.src}>
            <button type="button" onClick={() => setOpen(i)} aria-label={`كبّر: ${s.caption}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.src}
                alt=""
                width={s.w}
                height={s.h}
                loading="lazy"
                style={{ aspectRatio: `${s.w} / ${s.h}` }}
              />
            </button>
            <span>{s.caption}</span>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        className="sx-dialog"
        aria-label="التصميم بالحجم الكبير"
        onClose={() => setOpen(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") move(1);
          if (e.key === "ArrowRight") move(-1);
        }}
      >
        {shot && (
          <div className="sx-dialog-in">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shot.src} alt={shot.caption} width={shot.w} height={shot.h} />
            <div className="sx-dialog-bar">
              <span>{shot.caption}</span>
              <div className="sx-arrows">
                <button type="button" onClick={() => move(-1)} aria-label="السابق">
                  <Chevron back />
                </button>
                <button type="button" onClick={() => move(1)} aria-label="التالي">
                  <Chevron />
                </button>
                <button type="button" onClick={() => dialog.current?.close()} className="close">
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
