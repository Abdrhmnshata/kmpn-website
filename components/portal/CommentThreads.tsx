import type { EditThread } from "@/lib/portal/notion";

const STAMP = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

/** A client's comments with the team's answers: «أنت» and «فريق كامبين», never a name. */
export function CommentThreads({ threads }: { threads: EditThread[] }) {
  return (
    <div className="d-threads">
      {threads.map((t) => (
        <div key={t.id} className="d-thread">
          {t.messages.map((m, i) => (
            <div key={i} className={m.fromClient ? "d-msg d-msg-client" : "d-msg d-msg-team"}>
              <span className="d-msg-who">
                {m.fromClient ? "أنت" : "فريق كامبين"}
                {m.created ? ` · ${STAMP.format(new Date(m.created))}` : ""}
              </span>
              <p dir="auto">{m.text}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
