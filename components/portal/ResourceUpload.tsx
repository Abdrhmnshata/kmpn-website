"use client";

import { startTransition, useActionState, useId, useRef, useState } from "react";
import { removeResourceFileAction, sendResourceFiles, type FormState } from "@/app/auth-actions";
import { receiveResource, type TeamState } from "@/app/team/actions";
import { RESOURCE_FILE_MAX, RESOURCE_FILES_PER_SEND } from "@/lib/portal/format";
import { Notice } from "./FormBits";
import { ResourceText } from "./ResourceText";

/**
 * A row of «الموارد المطلوبة» with its «رفع الملفات» button. Each file goes
 * up on its own to /api/portal/resource-file (into Notion's storage); then
 * the action attaches them, with the link and the note, to the row in
 * Notion. The list keys rows by the Notion row, so a row keeps its state
 * when the page refreshes and its status changes.
 */

type Item = {
  key: string;
  file: File;
  progress: number;
  error?: string;
  upload?: { id: string; name: string };
};

const TOO_BIG = "أكبر من 4 ميجابايت: ضع رابطه في خانة الرابط.";

function size(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} م.ب` : `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;
}

function sendFile(resourceId: string, file: File, onProgress: (share: number) => void) {
  return new Promise<{ id: string; name: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/portal/resource-file");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      const body = (xhr.response ?? {}) as { id?: string; name?: string; error?: string };
      if (xhr.status >= 200 && xhr.status < 300 && body.id) resolve({ id: body.id, name: body.name ?? file.name });
      else reject(new Error(body.error ?? (xhr.status === 413 ? TOO_BIG : "تعذّر رفع الملف. حاول مرة أخرى.")));
    };
    xhr.onerror = () => reject(new Error("انقطع الاتصال أثناء الرفع. حاول مرة أخرى."));
    const form = new FormData();
    form.append("resource", resourceId);
    form.append("file", file);
    xhr.send(form);
  });
}

/** One file already on the row, with «حذف» for the client. */
function SentFile({ resourceId, index, file, canRemove }: {
  resourceId: string;
  index: number;
  file: { name: string; url: string };
  canRemove: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(removeResourceFileAction, {});
  const label = file.name || "ملف";
  return (
    <li className={state.error ? "ru-file ru-file-err" : "ru-file"}>
      <div className="ru-file-main">
        <a className="ru-file-name p-link" href={file.url} target="_blank" rel="noopener noreferrer" dir="auto">
          {label}
        </a>
        {state.error ? <span className="ru-file-meta">{state.error}</span> : null}
      </div>
      {canRemove ? (
        <form
          action={action}
          onSubmit={(e) => {
            if (!window.confirm(`حذف «${label}»؟ سيصل التعديل لفريقنا.`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="resource" value={resourceId} />
          <input type="hidden" name="index" value={index} />
          <input type="hidden" name="name" value={file.name} />
          <button type="submit" className="ru-remove" disabled={pending} aria-label={`حذف ${label}`}>
            {pending ? "…" : "×"}
          </button>
        </form>
      ) : null}
    </li>
  );
}

/** «تم الاستلام», for KMPN's team in a client's portal (/team, /admin/view). */
export function ReceiveResource({ customer, resourceId }: { customer: string; resourceId: string }) {
  const [state, action, pending] = useActionState<TeamState, FormData>(receiveResource, {});
  if (state.ok) return <span className="p-meta">{state.message}</span>;
  return (
    <form action={action} className="ru-receive">
      <input type="hidden" name="customer" value={customer} />
      <input type="hidden" name="resource" value={resourceId} />
      <button type="submit" className="btn-primary p-small-btn" disabled={pending}>
        {pending ? "…" : "تم الاستلام"}
      </button>
      {state.error ? <span className="ru-file-meta ru-error">{state.error}</span> : null}
    </form>
  );
}

export function ResourceRow({
  anchor,
  resourceId,
  name,
  description,
  hasText,
  files,
  comments,
  side,
  canUpload,
  waiting,
}: {
  /** The row's id on the page, for links straight to it. */
  anchor?: string;
  resourceId: string;
  name: string;
  /** What is asked for, from Notion. */
  description: string;
  /** The row has a text column in Notion, so the client can write in it. */
  hasText: boolean;
  /** What is on the row already (what the client sent, or the team put there). */
  files: { name: string; url: string }[];
  /** «التعليقات» on the row (./ItemComments.tsx). */
  comments?: React.ReactNode;
  /** The due date and status, rendered by the server. */
  side: React.ReactNode;
  /** The signed-in client: they can send files, take files off and rewrite the text. */
  canUpload: boolean;
  /** Still awaiting from the client: the button is the primary one. */
  waiting: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState("");
  const [state, action, sending] = useActionState<FormState, FormData>(sendResourceFiles, {});
  // After a send the row shows «وصل…»; «إضافة ملفات» opens a fresh form again.
  const [reopenedAfter, setReopenedAfter] = useState<FormState | null>(null);
  const sent = Boolean(state.ok) && reopenedAfter !== state;
  const busy = uploading || sending;

  const patch = (key: string, change: Partial<Item>) =>
    setItems((list) => list.map((it) => (it.key === key ? { ...it, ...change } : it)));

  function add(files: FileList | null) {
    if (!files?.length) return;
    const room = Math.max(0, RESOURCE_FILES_PER_SEND - items.length);
    setProblem(files.length > room ? `حتى ${RESOURCE_FILES_PER_SEND} ملفات في المرة الواحدة.` : "");
    const fresh: Item[] = Array.from(files)
      .slice(0, room)
      .map((file) => ({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        progress: 0,
        error: file.size > RESOURCE_FILE_MAX ? TOO_BIG : file.size === 0 ? "الملف فارغ." : undefined,
      }));
    setItems((list) => [...list, ...fresh]);
    if (input.current) input.current.value = "";
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const link = String(form.get("link") ?? "").trim();
    if (!items.length && !link) {
      setProblem("أرفق ملفًا أو ضع رابطًا.");
      return;
    }
    if (items.some((it) => it.file.size > RESOURCE_FILE_MAX || it.file.size === 0)) {
      setProblem("احذف الملفات المعلَّمة بالأحمر أولًا، وضع رابط الملفات الكبيرة.");
      return;
    }
    setProblem("");
    setUploading(true);
    const uploads: { id: string; name: string }[] = [];
    let failed = false;
    // One at a time: each request carries one file, and Notion allows about three calls a second.
    for (const it of items) {
      if (it.upload) {
        uploads.push(it.upload);
        continue;
      }
      patch(it.key, { error: undefined, progress: 0 });
      try {
        const upload = await sendFile(resourceId, it.file, (share) => patch(it.key, { progress: share }));
        patch(it.key, { upload, progress: 1 });
        uploads.push(upload);
      } catch (err) {
        patch(it.key, { error: err instanceof Error ? err.message : "تعذّر رفع الملف." });
        failed = true;
      }
    }
    setUploading(false);
    if (failed) {
      setProblem("لم يُرفع ملف أو أكثر. احذفه أو اضغط «إرسال» لإعادة المحاولة.");
      return;
    }
    form.set("resource", resourceId);
    form.set("uploads", JSON.stringify(uploads));
    startTransition(() => action(form));
  }

  const panel = (
    <form className="ru-wrap ru-form" onSubmit={submit} noValidate>
      <label
        htmlFor={`${id}-files`}
        className={`ru-drop${dragging ? " ru-drop-on" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!busy) add(e.dataTransfer.files);
        }}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 15V4" />
          <path d="m7 9 5-5 5 5" />
          <path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
        </svg>
        <strong>اسحب الملفات هنا أو اضغط لاختيارها</strong>
        <small>
          حتى {RESOURCE_FILES_PER_SEND} ملفات، و4 ميجابايت للملف. الملفات الأكبر (الفيديو مثلًا) ضع رابطها بالأسفل.
        </small>
        <input
          ref={input}
          id={`${id}-files`}
          type="file"
          multiple
          disabled={busy}
          className="ru-input"
          onChange={(e) => add(e.target.files)}
        />
      </label>

      {items.length ? (
        <ul className="ru-files">
          {items.map((it) => (
            <li key={it.key} className={it.error ? "ru-file ru-file-err" : "ru-file"}>
              <div className="ru-file-main">
                <span className="ru-file-name" dir="auto">
                  {it.file.name}
                </span>
                <span className="ru-file-meta">
                  {it.error
                    ? it.error
                    : it.upload
                      ? `${size(it.file.size)} · تم الرفع`
                      : uploading && it.progress > 0
                        ? `${size(it.file.size)} · ${Math.round(it.progress * 100)}٪`
                        : size(it.file.size)}
                </span>
                {uploading && !it.upload && !it.error ? (
                  <span className="ru-bar" aria-hidden="true">
                    <span style={{ width: `${Math.round(it.progress * 100)}%` }} />
                  </span>
                ) : null}
              </div>
              {busy ? null : (
                <button
                  type="button"
                  className="ru-remove"
                  aria-label={`حذف ${it.file.name}`}
                  onClick={() => setItems((list) => list.filter((x) => x.key !== it.key))}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      <label className="p-label">
        <span>أو رابط للملفات</span>
        <input
          className="field"
          name="link"
          type="url"
          dir="ltr"
          inputMode="url"
          maxLength={1000}
          defaultValue={state.values?.link}
          placeholder="https://drive.google.com/…"
          disabled={busy}
        />
      </label>

      <label className="p-label">
        <span>ملاحظة لفريقنا</span>
        <textarea
          className="field"
          name="note"
          rows={2}
          maxLength={1500}
          defaultValue={state.values?.note}
          placeholder="اختياري: ما الذي أرسلته، أو ما الذي سيصل لاحقًا."
          disabled={busy}
          style={{ resize: "vertical" }}
        />
      </label>

      <Notice error={problem || state.error} />

      <div className="d-request-actions">
        <button type="submit" className="btn-primary p-submit" disabled={busy} style={{ opacity: busy ? 0.7 : 1 }}>
          {uploading ? "جارٍ رفع الملفات…" : sending ? "جارٍ الإرسال…" : "إرسال إلى فريق كامبين"}
        </button>
        {busy ? null : (
          <button
            type="button"
            className="p-link p-plain"
            onClick={() => {
              setOpen(false);
              setProblem("");
            }}
          >
            إلغاء
          </button>
        )}
      </div>
    </form>
  );

  const button =
    canUpload && (!open || sent) ? (
      <button
        type="button"
        className={`${waiting && !sent ? "btn-primary" : "btn-outline"} p-small-btn`}
        onClick={() => {
          if (state.ok) {
            setReopenedAfter(state);
            setItems([]);
          }
          setProblem("");
          setOpen(true);
        }}
      >
        {waiting && !files.length && !sent ? "رفع الملفات" : "إضافة ملفات"}
      </button>
    ) : null;

  return (
    <article id={anchor} className={open && !sent ? "card p-row ru-row ru-row-open" : "card p-row ru-row"}>
      <div className="p-row-main">
        <h2>{name}</h2>
        <ResourceText resourceId={resourceId} name={name} text={description} canEdit={canUpload && hasText} />
        {files.length ? (
          <ul className="ru-files ru-sent" aria-label="الملفات">
            {files.map((f, i) => (
              <SentFile key={`${i}-${f.name}`} resourceId={resourceId} index={i} file={f} canRemove={canUpload} />
            ))}
          </ul>
        ) : null}
      </div>
      <div className="p-row-side">
        {side}
        {button}
      </div>
      {comments}
      {sent ? (
        <div className="ru-wrap">
          <Notice message={state.message} />
        </div>
      ) : open ? (
        panel
      ) : null}
    </article>
  );
}
