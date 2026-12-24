"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import type { ActState } from "@/lib/hr/form";
import { Notice } from "@/components/portal/FormBits";
import { flash } from "./Flash";

type Button = { label: string; name?: string; value?: string; outline?: boolean };
type Upload = (type: string, size: number, employee: string) => Promise<{ path: string; url: string } | { error: string }>;

/**
 * An HR form: its fields come from the page, this adds the buttons, says
 * how it went (Flash.tsx), and keeps what was typed when the answer is an error. With
 * `upload`, a chosen file goes straight to storage first and only its path
 * is sent on.
 */
export function Act({
  action,
  hidden = {},
  buttons,
  className = "h-form",
  upload,
  reset,
  children,
}: {
  action: (state: ActState, form: FormData) => Promise<ActState>;
  hidden?: Record<string, string | number>;
  buttons: Button[];
  className?: string;
  upload?: Upload;
  /** Empty the fields once it worked. */
  reset?: boolean;
  children?: React.ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [sending, setSending] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const [state, run, pending] = useActionState<ActState, FormData>(async (prev, data) => {
    const next = await action(prev, data);
    if (next.ok && next.message) flash(next.message);
    if (next.ok && reset) form.current?.reset();
    return next;
  }, {});
  const busy = pending || sending;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    setFileError(undefined);
    const file = data.get("file");
    data.delete("file");
    if (upload && file instanceof File && file.size) {
      setSending(true);
      try {
        const to = await upload(file.type, file.size, String(data.get("employee") ?? ""));
        if ("error" in to) return setFileError(to.error);
        const sent = await fetch(to.url, { method: "PUT", headers: { "content-type": file.type }, body: file });
        if (!sent.ok) return setFileError("الملف ما اترفعش. جرّب تاني.");
        data.set("path", to.path);
      } catch {
        return setFileError("الملف ما اترفعش. جرّب تاني.");
      } finally {
        setSending(false);
      }
    }
    startTransition(() => run(data));
  }

  return (
    <form ref={form} action={run} onSubmit={submit} className={className}>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <div className="h-answer">
        {buttons.map((b) => (
          <button
            key={b.label}
            type="submit"
            name={b.name}
            value={b.value}
            disabled={busy}
            className={`${b.outline ? "btn-outline" : "btn-primary"} p-submit h-btn`}
          >
            {busy && buttons.length === 1 ? "لحظة…" : b.label}
          </button>
        ))}
        <Notice error={fileError ?? state.error} />
      </div>
    </form>
  );
}

/** Opens the browser's print window, where the page can also be saved as a PDF. */
export function PrintButton() {
  return (
    <button type="button" className="btn-primary p-submit h-btn" onClick={() => window.print()}>
      اطبع أو احفظ PDF
    </button>
  );
}
