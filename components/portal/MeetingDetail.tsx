import Link from "next/link";
import type { Meeting, MeetingNotes, NoteBlock, NoteText } from "@/lib/portal/notion";
import { formatDate, meetingLabel } from "@/lib/portal/format";
import { Empty, Status } from "./Bits";

/**
 * One meeting's page: its title, date and status, then the two sections of
 * its Notion page the client may read, the agenda and the agreements (see
 * MEETING_SECTIONS in lib/portal/layer.ts). Shared by /portal/meetings/<id>
 * and the director's view / the local preview.
 */
export function MeetingDetail({
  meeting,
  notes,
  back,
}: {
  meeting: Meeting;
  /** null when Notion could not be read just now. */
  notes: MeetingNotes | null;
  /** The meetings list. */
  back: string;
}) {
  const [label, tone] = meetingLabel(meeting.status, meeting.date);
  return (
    <>
      <Link href={back} prefetch={false} className="p-link mt-back">
        → كل الاجتماعات
      </Link>
      <header className="p-head mt-head">
        <h1>{meeting.name}</h1>
        <div className="mt-meta">
          {meeting.date ? <span className="p-meta">{formatDate(meeting.date)}</span> : null}
          <Status label={label} tone={tone} />
        </div>
      </header>

      {notes === null ? (
        <div className="p-banner">تعذّر تحميل تفاصيل الاجتماع الآن. حاول مرة أخرى بعد قليل.</div>
      ) : (
        <div className="mt-sections">
          <section className="card p-card mt-section">
            <h2>الأجندة</h2>
            {notes.agenda.length ? (
              <Notes blocks={notes.agenda} />
            ) : (
              <Empty>لم تُكتب أجندة لهذا الاجتماع.</Empty>
            )}
          </section>
          <section className="card p-card mt-section">
            <h2>الاتفاقات</h2>
            {notes.agreements.length ? (
              <Notes blocks={notes.agreements} />
            ) : (
              <Empty>لم تُسجَّل اتفاقات لهذا الاجتماع بعد.</Empty>
            )}
          </section>
        </div>
      )}
    </>
  );
}

/** Every line of a section, in order. */
const allText = (blocks: NoteBlock[]): string =>
  blocks
    .map((b) => [b.text, ...(b.rows ?? []).flat()].flat().map((t) => t.text).join("") + allText(b.children))
    .join(" ");

/**
 * A section's direction follows its first letter: the team writes some in
 * English, some in Arabic. Set here, not with dir="auto": the CSS build turns
 * start/end paddings into rules keyed on the page language (Arabic).
 */
function directionOf(blocks: NoteBlock[]) {
  const first = allText(blocks).match(/[A-Za-z؀-ۿ]/)?.[0] ?? "";
  return /[A-Za-z]/.test(first) ? "ltr" : "rtl";
}

function Notes({ blocks }: { blocks: NoteBlock[] }) {
  return (
    <div className="mt-notes" dir={directionOf(blocks)}>
      <Blocks blocks={blocks} />
    </div>
  );
}

function Marked({ text }: { text: NoteText }) {
  return (
    <>
      {text.map((t, i) => {
        const inner = t.italic ? <em>{t.text}</em> : t.text;
        return t.bold ? <strong key={i}>{inner}</strong> : <span key={i}>{inner}</span>;
      })}
    </>
  );
}

/** Blocks in order, with neighbouring list items gathered into one list. */
function Blocks({ blocks }: { blocks: NoteBlock[] }) {
  const groups: NoteBlock[][] = [];
  for (const b of blocks) {
    const last = groups[groups.length - 1];
    const listed = b.kind === "li" || b.kind === "ol" || b.kind === "todo";
    if (listed && last && last[0].kind === b.kind) last.push(b);
    else groups.push([b]);
  }
  return (
    <>
      {groups.map((group, i) => {
        const kind = group[0].kind;
        if (kind === "li" || kind === "ol" || kind === "todo") {
          const List = kind === "ol" ? "ol" : "ul";
          return (
            <List key={i} className={kind === "todo" ? "mt-todos" : undefined}>
              {group.map((b, j) => (
                <li key={j} data-done={b.checked || undefined}>
                  {kind === "todo" ? (
                    <span className="mt-check" aria-label={b.checked ? "تم" : "لم يتم"}>
                      {b.checked ? "✓" : ""}
                    </span>
                  ) : null}
                  <span>
                    <Marked text={b.text} />
                  </span>
                  {b.children.length ? <Blocks blocks={b.children} /> : null}
                </li>
              ))}
            </List>
          );
        }
        const b = group[0];
        if (kind === "table") {
          return (
            <div key={i} className="mt-table">
              <table>
                <tbody>
                  {(b.rows ?? []).map((row, r) => (
                    <tr key={r}>
                      {row.map((cell, c) => (
                        <td key={c}>
                          <Marked text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        const Tag = kind === "h" ? "h3" : kind === "quote" ? "blockquote" : "p";
        return (
          <div key={i} className="mt-block">
            {b.text.length ? (
              <Tag>
                <Marked text={b.text} />
              </Tag>
            ) : null}
            {b.children.length ? (
              <div className="mt-nested">
                <Blocks blocks={b.children} />
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}
