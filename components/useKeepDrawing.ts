"use client";

import { startTransition, useEffect, useState } from "react";

/**
 * The answer sometimes arrives and React does not draw it: the button stays on
 * «لحظة…», though the change is saved, until anything on the page re-renders
 * (React 19.2 canary in Next 15.5.28). So while it waits, the form re-renders.
 */
export function useKeepDrawing(pending: boolean) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => tick((n) => n + 1), 400);
    return () => clearInterval(timer);
  }, [pending]);
}

/**
 * For a form's onSubmit in place of `action`: React resets a form once its
 * action returns, also after an error, which unticks its boxes on the screen
 * while the state still has them.
 */
export const sendKept = (action: (form: FormData) => void) => (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  startTransition(() => action(form));
};
