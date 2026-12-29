"use client";

import { useActionState, useState } from "react";
import { answerRequest, setClients, setTeam, type AdminState } from "@/app/admin/actions";
import { linkPartner } from "@/app/admin/partner-actions";
import { Notice, Submit } from "@/components/portal/FormBits";
import { sendKept, useKeepDrawing } from "@/components/useKeepDrawing";
import { NEED, REQUEST_MAX, plainName, type DoorRequest } from "@/lib/portal/doors";
import { formatDate } from "@/lib/portal/format";

/** What someone asked for at «الأبواب», with the director's answer. */

const AS: Record<DoorRequest["role"], string> = {
  client: "طالب يدخل كعميل",
  partner: "طالب يدخل كشريك",
  team: "طالب يدخل كموظف",
  project: "عايز يبدأ مشروع جديد",
};

export function RequestPanel({
  id,
  email,
  request,
  partners,
  matched,
}: {
  id: string;
  email: string;
  request: DoorRequest;
  /** The partners' portals that are open. */
  partners: { slug: string; name: string }[];
  /** The client chosen below because it has the name they wrote. */
  matched: string | null;
}) {
  const [saying, setSaying] = useState(false);
  const facts = [
    [request.role === "team" ? "القسم" : "كتب اسم الشركة", request.company],
    ["بيتواصل مع", request.contact],
    ["محتاج", request.needs.map((n) => NEED[n].what).join("، ")],
    ["الموبايل", request.phone],
    ["تفاصيل", request.more],
    ["بعت الطلب", request.at ? formatDate(request.at) : ""],
  ].filter(([, v]) => v);
  const declined = request.status === "declined";

  return (
    <section className="a-person-client a-ask">
      <h3>{AS[request.role]}</h3>
      <dl className="a-ask-facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      {declined ? (
        <p className="p-meta">
          مستنيين تعديله. كتبت له: «<bdi>{request.reason}</bdi>»
        </p>
      ) : null}
      {request.role === "client" ? (
        <p className="p-meta">
          {matched ? (
            <>
              اخترنالك <bdi>«{matched}»</bdi> تحت، نفس الاسم على نوشن. أول ما تربطه بابه هيتفتح.
            </>
          ) : (
            "اختار العميل تحت. أول ما تربطه بابه هيتفتح. مش لاقيه؟ ضيفه على نوشن الأول."
          )}
        </p>
      ) : request.role === "partner" ? (
        <PartnerAnswer email={email} partners={partners} company={request.company} />
      ) : request.role === "team" ? (
        <TeamAnswer id={id} />
      ) : (
        <Done id={id} at={request.at} />
      )}
      {request.role === "project" || declined ? null : saying ? (
        <Decline id={id} at={request.at} onBack={() => setSaying(false)} />
      ) : (
        <button type="button" className="p-link a-reset" onClick={() => setSaying(true)}>
          ارفض بملاحظة
        </button>
      )}
    </section>
  );
}

function useAnswer(run: (state: AdminState, form: FormData) => Promise<AdminState>) {
  const [state, action, pending] = useActionState<AdminState, FormData>(run, {});
  useKeepDrawing(pending);
  const said = <Notice error={state.error} message={state.ok ? state.message : undefined} />;
  return { send: sendKept(action), pending, said };
}

function PartnerAnswer({ email, partners, company }: { email: string; partners: { slug: string; name: string }[]; company: string }) {
  const { send, pending, said } = useAnswer(linkPartner);
  const same = partners.find((p) => plainName(p.name) === plainName(company));
  const [partner, setPartner] = useState(same?.slug ?? "");
  return (
    <form onSubmit={send} className="a-inline">
      <input type="hidden" name="email" value={email} />
      <select name="partner" className="field a-select" aria-label="الشريك" value={partner} onChange={(e) => setPartner(e.target.value)} required>
        <option value="">اختار الشريك</option>
        {partners.map((p) => (
          <option key={p.slug} value={p.slug}>
            {p.name}
          </option>
        ))}
      </select>
      <Submit busy={pending}>وافق واربطه</Submit>
      {said}
      <p className="p-meta a-ask-note">مش لاقيه؟ ضيف الشريك على نوشن وافتح بوابته من «بوابات الشركاء» الأول.</p>
    </form>
  );
}

function TeamAnswer({ id }: { id: string }) {
  const [manager, setManager] = useState(false);
  const { send, pending, said } = useAnswer((state, form) => (form.get("clients") ? setClients(state, form) : setTeam(state, form)));
  return (
    <form onSubmit={send} className="a-inline">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name={manager ? "clients" : "team"} value="1" />
      {[
        [false, "موظف"],
        [true, "أكاونت مانجر"],
      ].map(([value, label]) => (
        <label key={String(label)} className="a-pill">
          <input type="radio" name={`as-${id}`} checked={manager === value} onChange={() => setManager(value === true)} />
          <span>{label}</span>
        </label>
      ))}
      <Submit busy={pending}>وافق عليه</Submit>
      {said}
      <p className="p-meta a-ask-note">
        {manager ? "هيشوف بوابات كل العملاء ونشاطهم." : "هيدخل على صفحة الفريق من غير العملاء."}
      </p>
    </form>
  );
}

function Done({ id, at }: { id: string; at: string }) {
  const { send, pending, said } = useAnswer(answerRequest);
  return (
    <form onSubmit={send} className="a-inline">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="at" value={at} />
      <input type="hidden" name="answer" value="done" />
      <Submit busy={pending}>كلّمناه، اقفل الطلب</Submit>
      {said}
    </form>
  );
}

function Decline({ id, at, onBack }: { id: string; at: string; onBack: () => void }) {
  const { send, pending, said } = useAnswer(answerRequest);
  const [reason, setReason] = useState("اكتب اسم الشركة كما ورد في العقد، من فضلك.");
  return (
    <form onSubmit={send} className="a-ask-no">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="at" value={at} />
      <label>
        محتاج يعدّل إيه؟ هيظهر له على الباب
        <textarea name="reason" className="field" rows={2} maxLength={REQUEST_MAX.reason} value={reason} onChange={(e) => setReason(e.target.value)} required />
      </label>
      <div className="a-inline">
        <Submit variant="outline" busy={pending}>أكّد الرفض</Submit>
        <button type="button" className="p-link a-reset" onClick={onBack}>
          رجوع
        </button>
        {said}
      </div>
    </form>
  );
}
