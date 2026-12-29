import Link from "next/link";

export function Status({ label, tone }: { label: string; tone: string }) {
  return (
    <span className={`p-status p-status-${tone}`}>
      <span className="p-status-dot" aria-hidden="true" />
      {label}
    </span>
  );
}

export function Empty({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="p-empty">
      <p>{children}</p>
      {action}
    </div>
  );
}

export function PageHead({ title, lead }: { title: React.ReactNode; lead?: string }) {
  return (
    <header className="p-head">
      <h1>{title}</h1>
      {lead ? <p>{lead}</p> : null}
    </header>
  );
}

/** For the director and the team: a client's portal that could not be read just now. Not a 404, the client is there. */
export function TryAgain() {
  return (
    <main className="container" style={{ paddingBlock: "96px", display: "grid", gap: 12, justifyItems: "start" }}>
      <h1 style={{ fontSize: 26 }}>ماقدرناش نجيب البيانات دلوقتي</h1>
      <p>غالبًا ضغط مؤقت على نوشن. استنى نص دقيقة وجرّب تاني.</p>
      <a href="" className="btn-primary">
        جرّب تاني
      </a>
    </main>
  );
}

/**
 * Shown while the client's email isn't on any customer in Notion yet.
 * `unread`: Notion did not answer, so a linked client is not told otherwise.
 */
export function NotLinked({ verified, unread, support = "/portal/support" }: { verified: boolean; unread: boolean; support?: string }) {
  return (
    <div className="p-banner">
      {verified && unread ? (
        <>
          <strong>تعذّر تحميل بياناتك الآن.</strong> حدّث الصفحة بعد نصف دقيقة.
        </>
      ) : verified ? (
        <>
          <strong>حسابك جاهز.</strong> لم نربطه بمشاريعك بعد؛ إذا كنت عميلًا لكامبين{" "}
          <Link href={support} className="p-link">
            افتح تذكرة
          </Link>{" "}
          وسنربطه خلال يوم عمل.
        </>
      ) : (
        <>
          <strong>أكّد بريدك الإلكتروني</strong> من الرسالة التي أرسلناها لك، حتى تظهر مشاريعك
          وفواتيرك هنا.
        </>
      )}
    </div>
  );
}
