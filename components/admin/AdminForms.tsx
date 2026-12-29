"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useState } from "react";
import {
  linkEmail,
  saveSections,
  setClients,
  setTeam,
  unlinkEmail,
  updateTicket,
  type AdminState,
} from "@/app/admin/actions";
import { SECTIONS } from "@/lib/portal/layer";
import { SECTION_LABEL } from "@/lib/portal/nav";
import { TICKET_STATUS } from "@/lib/portal/format";
import type { TicketStatus } from "@/lib/portal/notion";
import { Notice, Submit } from "@/components/portal/FormBits";

/** The director's small forms on /admin; each writes to Notion. */

const LABEL: Record<string, string> = SECTION_LABEL;

function Result({ state }: { state: AdminState }) {
  return <Notice error={state.error} message={state.ok ? state.message : undefined} />;
}

/**
 * The answer sometimes arrives and React does not draw it: the button stays on
 * «لحظة…», though the change is saved, until anything on the page re-renders
 * (React 19.2 canary in Next 15.5.28). So while it waits, the form re-renders.
 */
function useKeepDrawing(pending: boolean) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => tick((n) => n + 1), 400);
    return () => clearInterval(timer);
  }, [pending]);
}

/** A signed-up account: put it on KMPN's team or take it off. The clients' portals are ClientsToggle. */
export function TeamToggle({ id, team }: { id: string; team: boolean }) {
  const [state, action, pending] = useActionState<AdminState, FormData>(setTeam, {});
  useKeepDrawing(pending);
  return (
    <form action={action} className="a-inline">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="team" value={team ? "0" : "1"} />
      <button type="submit" className="p-link a-reset">
        {team ? "شيله من الفريق" : "ضيفه لفريق كامبين"}
      </button>
      <Result state={state} />
    </form>
  );
}

/** Opens every client's portal, read-only, for an account manager, or closes them. */
export function ClientsToggle({ id, clients }: { id: string; clients: boolean }) {
  const [state, action, pending] = useActionState<AdminState, FormData>(setClients, {});
  useKeepDrawing(pending);
  return (
    <form action={action} className="a-inline">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="clients" value={clients ? "0" : "1"} />
      <Submit pending="لحظة…" variant={clients ? "outline" : undefined}>
        {clients ? "اقفل عنه العملاء" : "افتحله كل العملاء"}
      </Submit>
      <Result state={state} />
    </form>
  );
}

/** A client card: add an email that may open its portal. */
export function AddEmail({ clientId }: { clientId: string }) {
  const [state, action] = useActionState<AdminState, FormData>(linkEmail, {});
  return (
    <form action={action} className="a-inline">
      <input type="hidden" name="client" value={clientId} />
      <input
        type="email"
        name="email"
        className="field a-email"
        placeholder="name@company.com"
        required
        dir="ltr"
        aria-label="إيميل جديد"
      />
      <Submit pending="…" variant="outline">
        ضيف
      </Submit>
      <Result state={state} />
    </form>
  );
}

/**
 * Takes the client off a signed-up account, with whatever it was allowed to
 * see. A button of its own, not a form: it sits inside the account's form.
 */
export function UnlinkClient({ clientId, email }: { clientId: string; email: string }) {
  const [state, action, pending] = useActionState<AdminState, FormData>(unlinkEmail, {});
  return (
    <>
      <button
        type="button"
        disabled={pending}
        className="p-link a-reset a-unlink"
        onClick={() => {
          const form = new FormData();
          form.set("client", clientId);
          form.set("email", email);
          startTransition(() => action(form));
        }}
      >
        {pending ? "لحظة…" : "فك الربط"}
      </button>
      {state.error ? <Result state={state} /> : null}
    </>
  );
}

/**
 * One linked email, with a button that unlinks it. `sees` is what it may
 * open; `href` the page that changes it, once the person has an account.
 */
export function EmailChip({
  clientId,
  email,
  sees,
  href,
}: {
  clientId: string;
  email: string;
  sees: string;
  href?: string;
}) {
  const [state, action] = useActionState<AdminState, FormData>(unlinkEmail, {});
  return (
    <form action={action} className="a-chip">
      <input type="hidden" name="client" value={clientId} />
      <input type="hidden" name="email" value={email} />
      <span dir="ltr">{email}</span>
      {href ? (
        <Link href={href} prefetch={false} className="a-chip-sees">
          {sees}
        </Link>
      ) : (
        <span className="a-chip-sees">{sees}</span>
      )}
      <button type="submit" className="a-chip-x" aria-label={`شيل ${email}`} title="شيل الإيميل">
        ×
      </button>
      {state.error ? <Result state={state} /> : null}
    </form>
  );
}

/** Which portal sections a client opens; the rest show as «قريبًا». */
export function SectionsForm({
  clientId,
  open,
  isDefault,
}: {
  clientId: string;
  open: string[];
  isDefault: boolean;
}) {
  const [state, action] = useActionState<AdminState, FormData>(saveSections, {});
  return (
    <form action={action} className="a-sections">
      <input type="hidden" name="client" value={clientId} />
      <div className="a-checks">
        {SECTIONS.map((s) => (
          <label key={s} className="a-check">
            <input type="checkbox" name="section" value={s} defaultChecked={open.includes(s)} />
            <span>{LABEL[s] ?? s}</span>
          </label>
        ))}
      </div>
      <div className="a-inline">
        <Submit pending="…">احفظ الأقسام</Submit>
        {isDefault ? (
          <span className="p-meta">الأقسام الافتراضية</span>
        ) : (
          <button type="submit" name="reset" value="1" className="p-link a-reset">
            رجّع الافتراضي
          </button>
        )}
      </div>
      <Result state={state} />
    </form>
  );
}

const STATUSES: TicketStatus[] = ["new", "progress", "answered", "closed"];

/** The team's reply and status on one ticket. */
export function TicketReply({
  id,
  status,
  reply,
}: {
  id: string;
  status: TicketStatus;
  reply: string;
}) {
  const [state, action] = useActionState<AdminState, FormData>(updateTicket, {});
  return (
    <form action={action} className="a-reply">
      <input type="hidden" name="ticket" value={id} />
      <textarea
        name="reply"
        className="field"
        rows={3}
        maxLength={2000}
        defaultValue={reply}
        placeholder="ردّك على العميل، هيظهرله في البوابة."
        aria-label="الرد"
      />
      <div className="a-inline">
        <select name="status" className="field a-select" defaultValue={status === "new" ? "answered" : status} aria-label="الحالة">
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {TICKET_STATUS[s][0]}
            </option>
          ))}
        </select>
        <Submit pending="جارٍ الحفظ…">احفظ</Submit>
      </div>
      <Result state={state} />
    </form>
  );
}
