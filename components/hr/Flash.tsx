"use client";

import { useSyncExternalStore } from "react";

/**
 * «اتحفظ» after a form worked. Kept outside the forms: saving reloads the
 * page's data, and the form or line that was answered is often gone with it.
 */

let shown = "";
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(message: string) {
  shown = message;
  listeners.forEach((f) => f());
}

export function flash(message: string) {
  clearTimeout(timer);
  set(message);
  timer = setTimeout(() => set(""), 7000);
}

export function Flash() {
  const message = useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => shown,
    () => "",
  );
  return (
    <div role="status" className="hx-flash">
      {message ? <p>{message}</p> : null}
    </div>
  );
}
