"use client";

import { useActionState } from "react";
import { commentOnDelivery, type FormState } from "@/app/auth-actions";
import { Notice, Submit } from "./FormBits";

/** The comment box under a deliverable. Read-only in the director's view and the preview. */
export function DeliveryCommentForm({
  deliveryKey,
  placeholder,
  enabled,
}: {
  deliveryKey: string;
  placeholder: string;
  enabled: boolean;
}) {
  const [state, action] = useActionState<FormState, FormData>(commentOnDelivery, {});

  return (
    <form action={action} className="cd-form">
      <input type="hidden" name="delivery" value={deliveryKey} />
      <label className="cd-form-label" htmlFor={`comment-${deliveryKey}`}>
        أضف تعليقًا
      </label>
      <textarea
        id={`comment-${deliveryKey}`}
        key={state.ok ? "sent" : "draft"}
        className="field"
        name="message"
        rows={3}
        maxLength={1800}
        placeholder={placeholder}
        defaultValue={state.ok ? "" : state.values?.message}
        disabled={!enabled}
        required
      />
      <Notice error={state.error} message={state.ok ? state.message : undefined} />
      <div className="cd-form-actions">
        {enabled ? (
          <Submit pending="جارٍ الإرسال…">إرسال التعليق</Submit>
        ) : (
          <>
            <button type="button" className="btn-primary p-submit" disabled style={{ opacity: 0.5 }}>
              إرسال التعليق
            </button>
            <span className="cd-muted">معاينة: العميل يكتب تعليقه من حسابه.</span>
          </>
        )}
      </div>
    </form>
  );
}
