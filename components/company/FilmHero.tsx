"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";

/** Served with a one-year cache (next.config.ts): a new cut needs a new file name. */
const MEDIA = "/assets/story";

/** `at` is the second the chapter starts; `time` is the same moment as shown. */
const CHAPTERS = [
  { name: "شد الحزام", at: 0, time: "0:00" },
  { name: "أول عميل", at: 76, time: "1:16" },
  { name: "البوست اللي غيّر كل حاجة", at: 130.4, time: "2:10" },
  { name: "كامبين النهارده", at: 232.72, time: "3:52" },
];

/** Phones get the portrait cut; same breakpoint as the CSS (.film-hero). */
const NARROW = "(max-width: 639px)";

function onNarrowChange(callback: () => void) {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function PlayIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 4.6v14.8c0 .9 1 1.5 1.8 1L20.3 13c.7-.4.7-1.5 0-2L8.8 3.6C8 3.1 7 3.7 7 4.6Z" />
    </svg>
  );
}

/**
 * The first screen of /company: the founder's film, silent and looping behind
 * the headline, that plays with sound in the same place on a click.
 *
 * Only a still loads with the page. The short loop (about 1 MB) comes after it,
 * and the film itself is not requested before somebody asks to watch it.
 */
export function FilmHero() {
  const stage = useRef<HTMLElement>(null);
  const loop = useRef<HTMLVideoElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const watch = useRef<HTMLButtonElement>(null);

  const narrow = useSyncExternalStore(
    onNarrowChange,
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
  const [loopOn, setLoopOn] = useState(false);
  /** The film being watched. Its shape is fixed at the click, so turning the
   *  phone does not swap the file and lose the viewer's place. */
  const [playing, setPlaying] = useState<{ shape: string; at: number } | null>(null);
  const [onScreen, setOnScreen] = useState(true);
  const [inFront, setInFront] = useState(true);

  // The loop waits for the page, and stays off for visitors who asked for less
  // motion or less data.
  useEffect(() => {
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = () => setLoopOn(true);
    if (document.readyState === "complete") {
      start();
      return;
    }
    window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);

  useEffect(() => {
    if (!stage.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setOnScreen(entry.isIntersecting);
        setInFront(entry.intersectionRatio >= 0.5);
      },
      { threshold: [0, 0.5] },
    );
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = loop.current;
    if (!el) return;
    if (onScreen && !playing) {
      el.muted = true;
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [loopOn, narrow, onScreen, playing]);

  // No voice from a film that is scrolled out of sight. In full screen the page
  // behind it may move, which is not the viewer leaving.
  useEffect(() => {
    if (!onScreen && !document.fullscreenElement) film.current?.pause();
  }, [onScreen]);

  function play(at: number) {
    // Safari starts sound only from inside the click itself, so the player has
    // to be on the page before this handler returns.
    flushSync(() => setPlaying({ shape: narrow ? "portrait" : "landscape", at }));
    film.current?.focus({ preventScroll: true });
    // If the browser still refuses, the player's own controls are there.
    film.current?.play().catch(() => {});
  }

  function close() {
    flushSync(() => setPlaying(null));
    watch.current?.focus({ preventScroll: true });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && playing && !document.fullscreenElement) close();
  }

  return (
    <section
      ref={stage}
      className="film-hero"
      data-playing={playing !== null}
      data-front={inFront}
      aria-label="حكاية كامبين"
      onKeyDown={onKeyDown}
    >
      <picture>
        <source media={NARROW} srcSet={`${MEDIA}/still-portrait-v1.webp`} />
        <img
          className="film-hero-bg"
          src={`${MEDIA}/still-landscape-v1.webp`}
          alt=""
          fetchPriority="high"
        />
      </picture>
      {loopOn && (
        <video
          key={narrow ? "portrait" : "landscape"}
          ref={loop}
          className="film-hero-bg film-hero-loop"
          src={`${MEDIA}/loop-${narrow ? "portrait" : "landscape"}-v1.mp4`}
          muted
          loop
          playsInline
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={(event) => (event.currentTarget.style.opacity = "1")}
        />
      )}
      <span className="film-hero-shade" aria-hidden="true" />

      <div className="film-hero-copy">
        <span className="film-hero-pill">
          <span className="dot" />
          عن كامبين
        </span>
        <h1>
          رحلتنا بدأت بإطلاق متاجر حقيقية ونشرها، <em>ليست بداية إنشاء وكالة</em>.
        </h1>
        <div className="film-hero-cta">
          <button ref={watch} type="button" className="btn-primary" onClick={() => play(0)}>
            <PlayIcon />
            شاهد الحكاية
          </button>
          <span>
            <b className="num">5:05</b> دقائق<span className="film-hero-count"> في 4 فصول</span>، يرويها
            المؤسس
          </span>
        </div>
      </div>

      <div className="film-hero-chapters">
        {CHAPTERS.map((chapter) => (
          <button
            key={chapter.at}
            type="button"
            onClick={() => play(chapter.at)}
            aria-label={`شغّل الفيلم من فصل «${chapter.name}»، الدقيقة ${chapter.time}`}
          >
            <span>{chapter.name}</span>
            <span className="num">{chapter.time}</span>
          </button>
        ))}
      </div>

      {playing && (
        <div className="film-hero-player" data-shape={playing.shape}>
          <video
            ref={film}
            src={`${MEDIA}/film-${playing.shape}-v2.mp4#t=${playing.at}`}
            poster={`${MEDIA}/still-${playing.shape}-v1.webp`}
            controls
            playsInline
            aria-label="فيلم حكاية كامبين"
          />
          <button type="button" onClick={close} aria-label="إغلاق الفيلم" title="إغلاق الفيلم">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
}
