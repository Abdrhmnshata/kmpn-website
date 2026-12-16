import Link from "next/link";
import type { Meeting, NoteBlock, NoteText } from "@/lib/portal/notion";
import { formatDate, meetingLabel } from "@/lib/portal/format";
import { Empty, Status } from "./Bits";

/**
 * One meeting's page: its title, date and status, then its Notion page as
 * the team wrote it, text only (see MEETING_OPEN in lib/portal/layer.ts).
 * Only a meeting whose notes are signed off ("Closed & Noted") gets here.
 * Shared by /portal/meetings/<id> and the director's view / the preview.
 */
export function MeetingDetail({
  meeting,
  notes,
  back,
  comments,
}: {
  meeting: Meeting;
  /** null when Notion could not be read just now. */
  notes: NoteBlock[] | null;
  /** The meetings list. */
  back: string;
  /** «التعليقات» on the meeting, for the signed-in client. */
  comments?: React.ReactNode;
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
        <div className="p-banner mt-body">تعذّر تحميل محضر الاجتماع الآن. حاول مرة أخرى بعد قليل.</div>
      ) : (
        <article className="card p-card mt-body">
          {notes.length ? <Notes blocks={notes} /> : <Empty>لم يُكتب شيء في صفحة هذا الاجتماع بعد.</Empty>}
        </article>
      )}
      {comments ? <div className="card p-card mt-body">{comments}</div> : null}
    </>
  );
}

const LISTED = new Set<NoteBlock["kind"]>(["li", "ol", "todo"]);

/** Neighbouring list items of one kind gathered into one list; anything else alone. */
function groupsOf(blocks: NoteBlock[]) {
  const groups: NoteBlock[][] = [];
  for (const b of blocks) {
    const last = groups[groups.length - 1];
    if (LISTED.has(b.kind) && last && last[0].kind === b.kind) last.push(b);
    else groups.push([b]);
  }
  return groups;
}

const textOf = (blocks: NoteBlock[]): string =>
  blocks
    .map((b) => [b.text, ...(b.rows ?? []).flat()].flat().map((t) => t.text).join("") + " " + textOf(b.children))
    .join(" ");

type Dir = "ltr" | "rtl";

/** The direction of most of a text's letters; null when it has none. */
function directionOf(text: string): Dir | null {
  const arabic = text.match(/[؀-ۿ]/g)?.length ?? 0;
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  return arabic || latin ? (latin > arabic ? "ltr" : "rtl") : null;
}

/**
 * A line written the other way round from the page ("1) Business & Product"
 * in Arabic notes) reads in its own direction: when it starts in the other
 * script and is mostly in it. "SLA: زمن …" or "متوفّر: GA4, GTM …" stay
 * with the page.
 */
function lineDir(text: NoteText, page: Dir) {
  const line = text.map((t) => t.text).join("");
  const first = line.match(/[A-Za-z؀-ۿ]/)?.[0];
  if (!first) return undefined;
  const own: Dir = /[A-Za-z]/.test(first) ? "ltr" : "rtl";
  return own !== page && directionOf(line) === own ? own : undefined;
}

/**
 * The page reads in the direction of most of its letters: the team writes
 * some meetings in English and the minutes in Arabic, with English words
 * inside. Set here, not with dir="auto": the CSS build turns start/end
 * paddings into rules keyed on the page language (Arabic).
 */
function Notes({ blocks }: { blocks: NoteBlock[] }) {
  const dir = directionOf(textOf(blocks)) ?? "rtl";
  return (
    <div className="mt-notes" dir={dir}>
      <Blocks blocks={blocks} dir={dir} />
    </div>
  );
}

function Blocks({ blocks, dir }: { blocks: NoteBlock[]; dir: Dir }) {
  return (
    <>
      {groupsOf(blocks).map((group, i) => (
        <Group key={i} group={group} dir={dir} />
      ))}
    </>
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

function Group({ group, dir }: { group: NoteBlock[]; dir: Dir }) {
  const kind = group[0].kind;
  if (LISTED.has(kind)) {
    const List = kind === "ol" ? "ol" : "ul";
    return (
      <List className={kind === "todo" ? "mt-todos" : undefined}>
        {group.map((b, j) => (
          <li key={j} data-done={b.checked || undefined}>
            {kind === "todo" ? (
              <span className="mt-check" aria-label={b.checked ? "تم" : "لم يتم"}>
                {b.checked ? "✓" : ""}
              </span>
            ) : null}
            <span dir={lineDir(b.text, dir)}>
              <Marked text={b.text} />
            </span>
            {b.children.length ? <Blocks blocks={b.children} dir={dir} /> : null}
          </li>
        ))}
      </List>
    );
  }
  const b = group[0];
  if (kind === "hr") return <hr className="mt-hr" />;
  if (kind === "table") {
    return (
      <div className="mt-table">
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
  // The page title is the <h1>: Notion's heading 1 reads as <h2>, and so on.
  const Tag =
    kind === "h" ? (`h${Math.min((b.level ?? 3) + 1, 5)}` as "h2" | "h3" | "h4" | "h5") : kind === "quote" ? "blockquote" : "p";
  return (
    <div className="mt-block">
      {b.text.length ? (
        <Tag dir={lineDir(b.text, dir)}>
          <Marked text={b.text} />
        </Tag>
      ) : null}
      {b.children.length ? (
        <div className="mt-nested">
          <Blocks blocks={b.children} dir={dir} />
        </div>
      ) : null}
    </div>
  );
}
