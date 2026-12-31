"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { resendConfirmation, type FormState } from "@/app/auth-actions";
import { enter, sendRequest } from "@/app/portal/door-actions";
import { sendKept, useKeepDrawing } from "@/components/useKeepDrawing";
import { DOOR, NEED, NEEDS, REQUEST_MAX, WORK, WORKS, type DoorRequest, type Role } from "@/lib/portal/doors";
import type { DoorsState } from "@/lib/portal/home";
import { formatDate } from "@/lib/portal/format";
import { Status } from "./Bits";
import { Submit } from "./FormBits";
import "@/app/doors.css";

/**
 * «الأبواب»: the portal of a new account. It chooses a door (client, partner,
 * media buyer, new project, KMPN's team), says which company it is with, and waits here
 * until the director lets it in. Everyone else goes straight to their page.
 */

const CONTACT = "/contact";

type Look = "wide" | "ajar" | "wait" | "shut" | "open";
type Colour = Role | "plain";

const LINES = {
  go: "M19 12H5M11 6l-6 6 6 6",
  check: "m5 12.5 4.5 4.5L19 7.5",
  clock: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 7.5V12l3 2",
  home: "M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z",
};

function Line({ name, size = 22, width = 1.7 }: { name: keyof typeof LINES; size?: number; width?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      <path d={LINES[name]} />
    </svg>
  );
}

function Door({ of, look = "wide", note = false }: { of: Colour; look?: Look; note?: boolean }) {
  return (
    <span className="dr-door" data-of={of} data-look={look} aria-hidden="true">
      <i className="dr-light" />
      <i className="dr-ground" />
      <i className="dr-frame">
        <i className="dr-leaf">
          <b />
          <b />
          <u />
          {note ? (
            <i className="dr-note">
              <s />
              <s />
              <s />
            </i>
          ) : null}
        </i>
      </i>
    </span>
  );
}

/** A step's words beside its door. */
function Split({ children, of, look, note, title, about }: { children: React.ReactNode; of: Colour; look: Look; note?: boolean; title: string; about: string }) {
  return (
    <div className="dr-split">
      <div className="dr-body">{children}</div>
      <div className="dr-side" data-of={of}>
        <Door of={of} look={look} note={note} />
        <p className="dr-side-text">
          <strong>{title}</strong>
          <span>{about}</span>
        </p>
      </div>
    </div>
  );
}

const Contact = () => (
  <a href={CONTACT} className="btn-outline dr-soft">
    تواصل معنا
  </a>
);

export type Person = { firstName: string; email: string; company: string; phone: string };

export function Doors({ state, person, viewer = false }: { state: DoorsState; person: Person; viewer?: boolean }) {
  // Another answer from the server starts the page again from it.
  const key = state.kind === "door" ? `${state.request?.at}-${state.request?.status}` : state.kind;
  return (
    <section className="dr" aria-label="بوابة كامبين">
      {state.kind === "down" ? (
        <Down />
      ) : state.kind === "opened" ? (
        <Opened state={state} name={person.firstName} />
      ) : !state.verified ? (
        <Unconfirmed email={person.email} viewer={viewer} />
      ) : (
        <Choosing key={key} request={state.request} person={person} viewer={viewer} />
      )}
    </section>
  );
}

function Choosing({ request, person, viewer }: { request: DoorRequest | null; person: Person; viewer: boolean }) {
  /** What the person is looking at; null: what the server says. */
  const [at, setAt] = useState<Role | "doors" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const show = (next: Role | "doors") => {
    setAt(next);
    window.scrollTo({ top: 0 });
  };
  // The new step is read out, and Tab starts from its top.
  useEffect(() => {
    if (at) root.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [at]);

  const role = at === "doors" ? null : (at ?? (request?.status === "declined" ? request.role : null));
  const waiting = at === null && request?.status === "sent" ? request : null;
  return (
    <div ref={root} className="dr-steps">
      {waiting ? (
        waiting.role === "project" ? (
          <Sent onDoors={() => show("doors")} />
        ) : (
          <Waiting request={waiting} email={person.email} viewer={viewer} onEdit={() => show(waiting.role)} />
        )
      ) : role ? (
        <Ask
          key={role}
          role={role}
          request={request?.role === role ? request : null}
          person={person}
          viewer={viewer}
          onDoors={() => show("doors")}
        />
      ) : (
        <Welcome name={person.firstName} onPick={show} />
      )}
    </div>
  );
}

/* ------------------------------------------------------- the doors ---- */

function Welcome({ name, onPick }: { name: string; onPick: (role: Role) => void }) {
  const [picked, setPicked] = useState<Role | null>(null);
  useEffect(() => {
    if (!picked) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => onPick(picked), calm ? 0 : 420);
    return () => clearTimeout(timer);
  }, [picked, onPick]);
  return (
    <>
      <div className="dr-head">
        <h1 tabIndex={-1}>مرحبًا {name}، أي باب بابك؟</h1>
        <p>حسابك جاهز. كل باب يفتح لوحة مختلفة، ونحن نفتحه لك بعد مراجعة قصيرة.</p>
      </div>
      <ul className="dr-doors">
        {(["client", "partner", "buyer", "project"] as const).map((role) => (
          <li key={role}>
            <button type="button" className="dr-panel" data-of={role} data-picked={picked === role || undefined} onClick={() => setPicked(role)}>
              <Door of={role} />
              <span className="dr-panel-text">
                <strong>{DOOR[role].title}</strong>
                <span>{DOOR[role].about}</span>
              </span>
              <span className="dr-panel-go">
                <Line name="go" />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="dr-small">
        تعمل في كامبين؟{" "}
        <button type="button" onClick={() => onPick("team")}>
          اطلب حساب الفريق
        </button>{" "}
        <span aria-hidden="true">·</span> <a href={CONTACT}>تواصل معنا</a>
      </p>
    </>
  );
}

/* --------------------------------------------------------- the ask ---- */

const ASK: Record<Role, { title: string; lead: string }> = {
  client: { title: "أين نجد مشاريعك؟", lead: "نربط حسابك بمشاريع شركتك، فلا يراها أحد غيركم." },
  partner: { title: "ما اسم شركتك الشريكة؟", lead: "نربط حسابك باتفاقية الشراكة، فتتابع عملاءك وترشيحاتك." },
  buyer: { title: "عرّفنا بعملك", lead: "نفتح لك صفحة تضيف منها عملاءك، وتتابع حالة كل فرصة وعمولتك." },
  team: { title: "أهلًا بك في الفريق", lead: "نفتح لك حساب الموظفين بعد التأكد من بياناتك." },
  project: { title: "ماذا نبني معك؟", lead: "أخبرنا بما تحتاجه، ونتواصل معك لتحديد موعد استشارة." },
};

function Ask({ role, request, person, viewer, onDoors }: { role: Role; request: DoorRequest | null; person: Person; viewer: boolean; onDoors: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(sendRequest, {});
  useKeepDrawing(pending);
  const [v, setV] = useState({
    company: request?.company || (role === "team" ? "" : person.company),
    contact: request?.contact ?? "",
    phone: request?.phone || person.phone,
    more: request?.more ?? "",
    link: request?.link ?? "",
  });
  const [work, setWork] = useState<string>(request?.work ?? "");
  const [needs, setNeeds] = useState<readonly string[]>(request?.needs ?? []);
  const input = (name: keyof typeof v) => ({
    name,
    value: v[name],
    maxLength: REQUEST_MAX[name],
    className: "field",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [name]: e.target.value }),
  });
  const declined = request?.status === "declined";

  return (
    <Split of={role} look={declined ? "shut" : "ajar"} note={declined} title={DOOR[role].title} about={declined ? "عدّل طلبك ونراجعه من جديد" : DOOR[role].about}>
      <button type="button" className="dr-back" onClick={onDoors}>
        <Line name="go" size={18} />
        كل الأبواب
      </button>
      <div>
        {declined ? <Status label="يحتاج إلى تعديل" tone="bad" /> : null}
        <h1 tabIndex={-1}>{declined ? "تركنا لك ملاحظة على الباب" : ASK[role].title}</h1>
        {declined ? null : <p className="dr-lead">{ASK[role].lead}</p>}
      </div>
      <form onSubmit={viewer ? (e) => e.preventDefault() : sendKept(action)} className="dr-form" noValidate>
        <input type="hidden" name="role" value={role} />
        {declined ? (
          <div className="dr-quote">
            <p>رسالة من فريق كامبين</p>
            <p>{request.reason}</p>
          </div>
        ) : null}
        {role === "project" ? (
          <div className="dr-needs" role="group" aria-label="ما الذي تحتاجه؟">
            {NEEDS.map((n) => (
              <label key={n} className="dr-need">
                <input
                  type="checkbox"
                  name="need"
                  value={n}
                  checked={needs.includes(n)}
                  onChange={() => setNeeds(needs.includes(n) ? needs.filter((x) => x !== n) : [...needs, n])}
                />
                <i className="dr-logo" data-unit={NEED[n].logo} role="img" aria-label={NEED[n].unit} />
                <strong>{NEED[n].verb}</strong>
                <span>{NEED[n].what}</span>
              </label>
            ))}
          </div>
        ) : null}
        {role === "buyer" ? (
          <>
            <label className="dr-label">
              رقم الواتساب
              <input {...input("phone")} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" />
            </label>
            <div className="dr-label" role="radiogroup" aria-label="أين تعمل؟">
              <span>أين تعمل؟</span>
              <div className="dr-picks">
                {WORKS.map((w) => (
                  <label key={w}>
                    <input type="radio" name="work" value={w} checked={work === w} onChange={() => setWork(w)} />
                    <span>{WORK[w]}</span>
                  </label>
                ))}
              </div>
            </div>
            <label className="dr-label">
              رابط LinkedIn أو أعمالك (اختياري)
              <input {...input("link")} inputMode="url" autoComplete="url" dir="ltr" placeholder="linkedin.com/in/…" />
            </label>
          </>
        ) : (
          <div className={role === "project" ? "dr-two" : "dr-one"}>
            <label className="dr-label">
              {role === "team" ? "القسم" : role === "project" ? "اسم نشاطك التجاري" : role === "partner" ? "اسم الشركة" : "اسم الشركة أو المتجر"}
              <input {...input("company")} autoComplete={role === "team" ? "off" : "organization"} placeholder={role === "team" ? "مثال: التصميم" : undefined} />
            </label>
            {role === "project" ? (
              <label className="dr-label">
                رقم الجوال
                <input {...input("phone")} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" />
              </label>
            ) : null}
            {role === "client" || role === "partner" ? (
              <label className="dr-label">
                من تتواصل معه في كامبين؟ (اختياري)
                <input {...input("contact")} autoComplete="off" placeholder="اسم الشخص" />
              </label>
            ) : null}
          </div>
        )}
        {role === "project" ? (
          <label className="dr-label">
            تفاصيل أكثر (اختياري)
            <textarea {...input("more")} rows={3} />
          </label>
        ) : null}
        {state.error ? (
          <p className="dr-error" role="alert">
            {state.error}
          </p>
        ) : null}
        <div className="dr-actions">
          {viewer ? (
            <button type="button" className="btn-primary p-submit" disabled>
              إرسال الطلب
            </button>
          ) : (
            <Submit pending="جارٍ الإرسال…" busy={pending}>{declined ? "إعادة الإرسال" : "إرسال الطلب"}</Submit>
          )}
          {declined ? <Contact /> : role === "project" ? null : <p className="dr-small">نراجعه خلال يوم عمل.</p>}
        </div>
      </form>
    </Split>
  );
}

/* ------------------------------------------------------- the answer ---- */

/** The page looks again by itself: it opens here once the director says yes. */
const LOOK_MS = 60_000;

function Waiting({ request, email, viewer, onEdit }: { request: DoorRequest; email: string; viewer: boolean; onEdit: () => void }) {
  const router = useRouter();
  useEffect(() => {
    if (viewer) return;
    const look = () => document.visibilityState === "visible" && router.refresh();
    const timer = setInterval(look, LOOK_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [router, viewer]);
  const { title } = DOOR[request.role];
  return (
    <Split of={request.role} look="wait" title={title} about="نراجع طلبك الآن">
      <div>
        <Status label="بانتظار الموافقة" tone="warn" />
        <h1 tabIndex={-1}>طلبك وصل، والباب على وشك أن يُفتح</h1>
      </div>
      <ol className="dr-track">
        <li data-done>
          <span className="dr-dot">
            <Line name="check" size={20} width={2.4} />
          </span>
          <p>
            <strong>وصلنا طلبك</strong>
            <span>{formatDate(request.at)}</span>
          </p>
        </li>
        <li data-now>
          <span className="dr-dot">
            <Line name="clock" size={20} width={2} />
          </span>
          <p>
            <strong>نراجعه الآن</strong>
            <span>خلال يوم عمل</span>
          </p>
        </li>
        <li>
          <span className="dr-dot">
            <Line name="home" size={20} />
          </span>
          <p>
            <strong>تفتح لوحتك</strong>
            <span>هنا في الصفحة نفسها، دون خطوة منك</span>
          </p>
        </li>
      </ol>
      <dl className="dr-facts">
        <div>
          <dt>نوع الحساب</dt>
          <dd>{title}</dd>
        </div>
        <div>
          <dt>{request.role === "team" ? "القسم" : request.work ? "أين تعمل" : "الشركة"}</dt>
          <dd>
            <bdi>{request.work ? WORK[request.work] : request.company}</bdi>
          </dd>
        </div>
        <div>
          <dt>البريد</dt>
          <dd>
            <bdi dir="ltr">{email}</bdi>
          </dd>
        </div>
      </dl>
      <div className="dr-actions">
        <button type="button" className="btn-outline" onClick={onEdit}>
          تعديل الطلب
        </button>
        <Contact />
      </div>
    </Split>
  );
}

function Sent({ onDoors }: { onDoors: () => void }) {
  return (
    <Split of="project" look="open" title={DOOR.project.title} about="طلبك مع فريقنا">
      <div>
        <Status label="وصلنا طلبك" tone="ok" />
        <h1 tabIndex={-1}>نبدأ من هنا</h1>
        <p className="dr-lead">يتواصل معك فريقنا على رقم الجوال الذي كتبته لتحديد موعد الاستشارة.</p>
      </div>
      <div className="dr-actions">
        <a href="/portfolio" className="btn-primary">
          شاهد أعمالنا
        </a>
        <button type="button" className="btn-outline" onClick={onDoors}>
          كل الأبواب
        </button>
      </div>
    </Split>
  );
}

function Opened({ state, name }: { state: Extract<DoorsState, { kind: "opened" }>; name: string }) {
  const [look, setLook] = useState<Look>("shut");
  useEffect(() => {
    const timer = setTimeout(() => setLook("open"), 450);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Split of={state.role} look={look} title={DOOR[state.role].title} about={DOOR[state.role].about}>
      <div>
        <Status label="تمت الموافقة" tone="ok" />
        <h1>أهلًا {name}، بابك مفتوح</h1>
        <p className="dr-lead">
          {state.linkedTo ? (
            <>
              حسابك مرتبط الآن بـ«<bdi>{state.linkedTo}</bdi>».
            </>
          ) : (
            "حسابك جاهز الآن."
          )}
        </p>
      </div>
      <form action={enter} className="dr-actions">
        <Submit>ادخل لوحتك</Submit>
      </form>
    </Split>
  );
}

function Unconfirmed({ email, viewer }: { email: string; viewer: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resendConfirmation, {});
  useKeepDrawing(pending);
  return (
    <Split of="plain" look="shut" title="خطوة واحدة" about="تأكيد البريد">
      <div>
        <h1>أكّد بريدك أولًا</h1>
        <p className="dr-lead">
          افتح الرسالة التي أرسلناها إلى{" "}
          <strong>
            <bdi dir="ltr">{email}</bdi>
          </strong>{" "}
          واضغط رابط التأكيد، ثم تظهر لك الأبواب.
        </p>
      </div>
      {state.ok ? (
        <p role="status" className="p-notice p-notice-ok">
          أُرسلت الرسالة. راجع بريدك.
        </p>
      ) : (
        <form action={viewer ? undefined : action} className="dr-actions">
          <button type="submit" className="btn-outline" disabled={viewer || pending}>
            {pending ? "لحظة…" : "إعادة إرسال الرسالة"}
          </button>
        </form>
      )}
      {state.error ? (
        <p className="dr-error" role="alert">
          {state.error}
        </p>
      ) : null}
    </Split>
  );
}

function Down() {
  return (
    <Split of="plain" look="shut" title="لحظات" about="نعيد المحاولة">
      <div>
        <h1>تعذّر تحميل بياناتك</h1>
        <p className="dr-lead">حسابك بخير. حدّث الصفحة بعد نصف دقيقة.</p>
      </div>
      <div className="dr-actions">
        <a href="/portal" className="btn-primary">
          تحديث الصفحة
        </a>
      </div>
    </Split>
  );
}
