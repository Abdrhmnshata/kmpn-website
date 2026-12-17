"use client";

import { useActionState, useCallback, useEffect, useId, useState } from "react";
import type { EditThread } from "@/lib/portal/notion";
import { commentOnItem, type FormState } from "@/app/auth-actions";
import { COMMENT_MAX, type CommentKind } from "@/lib/portal/format";
import { CommentThreads } from "./CommentThreads";
import { Notice, Submit } from "./FormBits";

/**
 * «التعليقات» on a project, a deliverable, a requested resource, a meeting or
 * a library piece: what the client writes becomes a Notion comment on that
 * row's own page, and the team's answer there shows here. The comments are
 * read when the box is opened (/api/portal/comments), unless the page
 * already has them (`initial`).
 *
 * Sits inside a wrapping flex row or a grid: the button stays with the row,
 * the box takes a full line under it.
 */

const PLACEHOLDER: Record<CommentKind, string> = {
  project: "سؤال أو ملاحظة على المشروع؟ اكتبها هنا.",
  deliverable: "مثال: تكبير اللوجو في آخر 3 ثوانٍ، وتغيير الموسيقى.",
  resource: "سؤال عن المطلوب، أو موعد إرساله؟ اكتبه هنا.",
  meeting: "إضافة أو تصحيح على الاجتماع؟ اكتبها هنا.",
  library: "ملاحظتك على هذه القطعة: لقطة، نص، موسيقى…",
};

export function ItemComments({
  kind,
  id,
  name,
  enabled,
  initial,
  start = false,
  small = false,
  placeholder,
}: {
  kind: CommentKind;
  /** The row's Notion id. */
  id: string;
  /** The row's title, for screen readers. */
  name: string;
  /** The signed-in client; false in the team's view and the preview, which only show `initial`. */
  enabled: boolean;
  /** Comments the page has already read. */
  initial?: EditThread[];
  /** Open from the start. */
  start?: boolean;
  /** A text button, for a line inside a card. */
  small?: boolean;
  /** An example of what to write, when the kind's own does not fit. */
  placeholder?: string;
}) {
  const field = useId();
  const [open, setOpen] = useState(start || Boolean(initial?.length));
  const [threads, setThreads] = useState<EditThread[] | null>(initial ?? null);
  const [problem, setProblem] = useState("");
  const [state, action] = useActionState<FormState, FormData>(commentOnItem, {});

  const load = useCallback(async () => {
    setProblem("");
    try {
      const res = await fetch(`/api/portal/comments?${new URLSearchParams({ kind, id })}`);
      const body = (await res.json()) as { threads?: EditThread[]; error?: string };
      if (body.threads) setThreads(body.threads);
      else setProblem(body.error ?? "تعذّر تحميل التعليقات الآن.");
    } catch {
      setProblem("تعذّر تحميل التعليقات الآن.");
    }
  }, [kind, id]);

  // A comment just sent: read them again, so it shows as Notion has it.
  useEffect(() => {
    if (state.ok) void load();
  }, [state, load]);

  if (!enabled) {
    return initial?.length ? (
      <section className="cm-box" aria-label={`التعليقات على ${name}`}>
        <CommentThreads threads={initial} />
      </section>
    ) : null;
  }

  return (
    <>
      {start ? null : (
        <button
          type="button"
          className={small ? "cm-open cm-open-small" : "cm-open"}
          aria-expanded={open}
          aria-label={`التعليقات على ${name}`}
          onClick={() => {
            if (!open && threads === null) void load();
            setOpen(!open);
          }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12a8 8 0 0 1-8 8H4l2.2-3.1A8 8 0 1 1 21 12Z" />
          </svg>
          التعليقات
          {threads?.length ? <span className="num cm-count">{threads.length}</span> : null}
        </button>
      )}
      {open ? (
        <section className="cm-box" aria-label={`التعليقات على ${name}`}>
          {start ? <h2 className="cm-title">التعليقات</h2> : null}
          {threads?.length ? (
            <CommentThreads threads={threads} />
          ) : problem ? (
            <p className="cd-muted">
              {problem}{" "}
              <button type="button" className="p-link p-plain" onClick={() => void load()}>
                حاول مرة أخرى
              </button>
            </p>
          ) : threads ? (
            <p className="cd-muted">لا توجد تعليقات بعد. ما تكتبه يصل لفريق كامبين مباشرة، ويظهر ردهم هنا.</p>
          ) : (
            <p className="cd-muted">جارٍ تحميل التعليقات…</p>
          )}
          <form action={action} className="cd-form">
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="item" value={id} />
            <label className="cd-form-label" htmlFor={field}>
              أضف تعليقًا
            </label>
            <textarea
              id={field}
              className="field"
              name="message"
              rows={3}
              maxLength={COMMENT_MAX}
              placeholder={placeholder ?? PLACEHOLDER[kind]}
              defaultValue={state.ok ? "" : state.values?.message}
              required
            />
            <small className="cd-muted">لا تكتب كلمات مرور أو أكواد دخول هنا.</small>
            <Notice error={state.error} message={state.ok ? state.message : undefined} />
            <div className="cd-form-actions">
              <Submit pending="جارٍ الإرسال…">إرسال التعليق</Submit>
            </div>
          </form>
        </section>
      ) : null}
    </>
  );
}
