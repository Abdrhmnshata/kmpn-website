"use client";

import { useActionState, useId, useState } from "react";
import { editResource, type FormState } from "@/app/auth-actions";
import { RESOURCE_TEXT_MAX } from "@/lib/portal/format";
import { Notice, Submit } from "./FormBits";

/**
 * A resource's text (its Description in Notion), which the client can
 * rewrite. The form carries the text they started from: if the team changed
 * it meanwhile, the action writes nothing and gives the team's text back,
 * shown here above what the client typed.
 */
export function ResourceText({
  resourceId,
  name,
  text,
  canEdit,
}: {
  resourceId: string;
  /** The row's title, for screen readers. */
  name: string;
  text: string;
  canEdit: boolean;
}) {
  const field = useId();
  const [editing, setEditing] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(editResource, {});
  // A saved form closes; «تعديل» opens a fresh one, with no answer of an earlier save in it.
  const [openedAfter, setOpenedAfter] = useState<FormState | null>(null);
  const answer = openedAfter === state ? {} : state;
  const open = editing && !answer.ok;

  if (open) {
    return (
      <form action={action} className="ru-edit">
        <input type="hidden" name="resource" value={resourceId} />
        <input type="hidden" name="before" value={answer.values?.before ?? text} />
        <Notice error={answer.error} />
        {answer.values?.current !== undefined ? (
          <div className="ru-theirs">
            <strong>النص الحالي</strong>
            <p dir="auto">{answer.values.current || "لا يوجد نص الآن."}</p>
          </div>
        ) : null}
        <label className="cd-form-label" htmlFor={field}>
          تفاصيل المورد
        </label>
        <textarea
          id={field}
          className="field"
          name="text"
          rows={5}
          dir="auto"
          maxLength={RESOURCE_TEXT_MAX}
          defaultValue={answer.values?.text ?? text}
          placeholder="اكتب البيانات أو التفاصيل المطلوبة هنا."
          autoFocus
        />
        <small className="cd-muted">يصل تعديلك لفريقنا مباشرة. لا تكتب كلمات مرور أو أكواد دخول هنا.</small>
        <div className="d-request-actions">
          <Submit pending="جارٍ الحفظ…">حفظ التعديل</Submit>
          <button type="button" className="p-link p-plain" onClick={() => setEditing(false)}>
            إلغاء
          </button>
        </div>
      </form>
    );
  }

  return (
    <>
      {text ? (
        <p className="ru-desc" dir="auto">
          {text}
        </p>
      ) : null}
      {canEdit ? (
        <button
          type="button"
          className="p-link p-plain ru-edit-open"
          aria-label={`${text ? "تعديل تفاصيل" : "إضافة تفاصيل إلى"} ${name}`}
          onClick={() => {
            setOpenedAfter(state);
            setEditing(true);
          }}
        >
          {text ? "تعديل التفاصيل" : "إضافة تفاصيل"}
        </button>
      ) : null}
      {editing && answer.ok ? <Notice message={answer.message} /> : null}
    </>
  );
}
