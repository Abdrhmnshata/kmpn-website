/**
 * Runs the partner stories as an endless row.
 *
 * The track holds three identical sets; the first and last are copies. It is a
 * real scroll area, so swipe and trackpad work by themselves, and whenever the
 * middle set is left behind the position jumps by exactly one set, which looks
 * the same. Works in both directions of writing: `dir` is the sign scrollLeft
 * takes when moving forward.
 */
export function startStoryLoop(root: HTMLElement): () => void {
  const track = root.querySelector<HTMLElement>(".p-loop-track")!;
  const nav = root.querySelector<HTMLElement>(".p-loop-nav")!;
  const play = root.querySelector<HTMLButtonElement>("[data-play]")!;
  const sets = Array.from(track.querySelectorAll<HTMLElement>(".p-loop-set"));
  const dir = getComputedStyle(track).direction === "rtl" ? -1 : 1;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const off = new AbortController();
  const on = (t: EventTarget, type: string, f: (e: never) => void, o: AddEventListenerOptions = {}) =>
    t.addEventListener(type, f as EventListener, { ...o, signal: off.signal });

  const SPEED = 26; // px a second
  const REST = 8000; // stillness after someone moves it by hand

  // Mouse users can press the links in the copies; Tab only meets the real ones.
  for (const a of track.querySelectorAll<HTMLElement>("[data-copy] a")) a.tabIndex = -1;

  let size = 0; // one set, gap included
  let lead = 0; // the faded edge, which a card at rest stays clear of
  let pos = 0; // distance from the start, always positive
  let loops = false;
  let stopped = calm.matches; // by the button, or by the system setting
  let hover = false;
  let focus = false;
  let seen = false;
  let restUntil = 0;
  let glide: { from: number; to: number; t: number } | null = null;
  let drag: { x: number; pos: number; moved: boolean } | null = null;
  let frame = 0;
  let last = 0;
  let wrote = 0;

  const read = () => track.scrollLeft * dir;
  const write = () => {
    if (loops) {
      while (pos >= size * 2 - lead) shift(-size);
      while (pos < size - lead - 1) shift(size);
    }
    track.scrollLeft = pos * dir;
    wrote = read();
  };
  const shift = (by: number) => {
    pos += by;
    if (glide) {
      glide.from += by;
      glide.to += by;
    }
    if (drag) drag.pos += by;
  };
  const step = () => {
    const c = sets[1].children;
    return c.length > 1 ? Math.abs((c[1] as HTMLElement).offsetLeft - (c[0] as HTMLElement).offsetLeft) : size;
  };

  const measure = () => {
    const was = size ? ((pos + lead) % size) / size : 0;
    lead = parseFloat(getComputedStyle(track).scrollPaddingInlineStart);
    root.classList.remove("is-still");
    size = Math.abs(sets[1].offsetLeft - sets[0].offsetLeft);
    // With too few stories to fill the row the copies would show beside their originals.
    // And a row that is not on screen (size 0) has nothing to turn.
    loops = size > 0 && size >= track.clientWidth;
    root.classList.toggle("is-still", !loops);
    nav.hidden = !loops;
    pos = loops ? size + was * size - lead : 0;
    write();
  };

  const paint = () => {
    play.setAttribute("aria-label", stopped ? play.dataset.play! : play.dataset.pause!);
    root.classList.toggle("is-stopped", stopped);
  };
  const rest = () => {
    restUntil = performance.now() + REST;
  };

  const tick = (now: number) => {
    const dt = Math.min(now - last, 64);
    last = now;
    if (glide) {
      const k = Math.min(1, (now - glide.t) / 420);
      pos = glide.from + (glide.to - glide.from) * (1 - (1 - k) ** 3);
      if (k === 1) glide = null;
      write();
    } else if (!drag && Math.abs(read() - wrote) > 1) {
      // Swipe, trackpad or the scroll bar moved it: follow, and leave it alone for a while.
      pos = read();
      rest();
      if (pos >= size * 2 - lead || pos < size - lead - 1) write();
      else wrote = pos;
    } else if (!stopped && !hover && !focus && !drag && now > restUntil) {
      pos += (SPEED * dt) / 1000;
      write();
    }
    frame = seen && loops ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    if (!frame && seen && loops) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
  const go = (by: number) => {
    const s = step();
    const at = (glide ? glide.to : pos) + lead;
    // Land on a card's edge.
    const to = (by > 0 ? Math.floor(at / s + 0.02) + 1 : Math.ceil(at / s - 0.02) - 1) * s - lead;
    rest();
    if (calm.matches) {
      pos = to;
      write();
    } else glide = { from: pos, to, t: performance.now() };
    wake();
  };

  on(nav, "click", (e: MouseEvent) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!b) return;
    if (b.dataset.go) go(Number(b.dataset.go));
    else {
      stopped = !stopped;
      restUntil = 0;
      paint();
    }
  });
  on(track, "keydown", (e: KeyboardEvent) => {
    if (e.target !== track || !loops) return;
    const by = e.key === "ArrowRight" ? dir : e.key === "ArrowLeft" ? -dir : 0;
    if (!by) return;
    e.preventDefault();
    go(by);
  });
  on(track, "pointerenter", (e: PointerEvent) => {
    if (e.pointerType === "mouse") hover = true;
  });
  on(track, "pointerleave", () => {
    hover = false;
  });
  on(track, "focusin", () => {
    focus = track.matches(":focus-visible") || !!track.querySelector(":focus-visible");
  });
  on(track, "focusout", () => {
    focus = false;
  });
  on(track, "touchstart", () => {
    glide = null;
    hover = true;
  }, { passive: true });
  for (const t of ["touchend", "touchcancel"]) {
    on(track, t, () => {
      hover = false;
      rest();
    });
  }
  on(track, "pointerdown", (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button === 0 && loops) {
      glide = null;
      drag = { x: e.clientX, pos, moved: false };
    }
  });
  on(window, "pointermove", (e: PointerEvent) => {
    if (!drag) return;
    const d = e.clientX - drag.x;
    if (!drag.moved && Math.abs(d) < 6) return;
    drag.moved = true;
    track.classList.add("is-drag");
    pos = drag.pos - d * dir;
    write();
  });
  const drop = () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    track.classList.remove("is-drag");
    if (!moved) return;
    rest();
    // The press that ended a drag is not a press on a link.
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    track.addEventListener("click", stop, { capture: true, once: true });
    setTimeout(() => track.removeEventListener("click", stop, true), 0);
  };
  on(window, "pointerup", drop);
  on(window, "pointercancel", drop);
  on(calm, "change", () => {
    stopped = calm.matches;
    paint();
  });

  const size$ = new ResizeObserver(() => {
    measure();
    wake();
  });
  size$.observe(track);
  const view = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    wake();
  });
  view.observe(root);

  measure();
  paint();
  return () => {
    off.abort();
    size$.disconnect();
    view.disconnect();
    cancelAnimationFrame(frame);
  };
}
