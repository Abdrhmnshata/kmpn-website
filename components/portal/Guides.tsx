import type { Deliverable, EditThread } from "@/lib/portal/notion";
import { deliverableStatus, formatDate } from "@/lib/portal/format";
import { Status } from "./Bits";
import { GuideVideo } from "./GuideVideo";
import { ItemComments } from "./ItemComments";
import { Files } from "./V1Views";

/**
 * «الأدلة الإرشادية»: deliverables of the type "Guidelines", a tab of their
 * own in «التسليمات». A guide is there to be watched or read, so its video
 * takes the full width, under what it is for.
 */

export const GUIDES = "Guidelines";

export const isGuide = (d: Deliverable) => d.types.some((t) => t.trim().toLowerCase() === GUIDES.toLowerCase());

export function GuidesView({
  guides,
  threads,
  canRequest,
}: {
  guides: Deliverable[];
  threads: Record<string, EditThread[]>;
  canRequest: boolean;
}) {
  return (
    <div className="g-list">
      {guides.map((d) => {
        const [label, tone] = deliverableStatus(d.status);
        const videos = d.files.filter((f) => f.kind === "video");
        return (
          <article key={d.id} className="card d-card">
            <div className="d-card-head">
              <div className="d-card-title">
                <h3 dir="auto">{d.name}</h3>
                {d.date ? <span className="p-meta">{formatDate(d.date)}</span> : null}
              </div>
              <Status label={label} tone={tone} />
            </div>
            {d.note ? (
              <p className="g-note" dir="auto">
                {d.note}
              </p>
            ) : null}
            {videos.map((f, i) => (
              <div key={`${d.id}-${i}`} className="g-media">
                <GuideVideo src={f.url} title={d.name} />
                <a href={f.url} target="_blank" rel="noopener noreferrer" className="p-link g-open">
                  فتح الفيديو في صفحة مستقلة
                </a>
              </div>
            ))}
            <Files files={d.files.filter((f) => f.kind !== "video")} />
            <ItemComments
              kind="deliverable"
              id={d.id}
              name={d.name}
              enabled={canRequest}
              initial={threads[d.id]}
              placeholder="سؤال عن خطوة، أو نقطة تحتاج توضيحًا؟ اكتبها هنا."
            />
          </article>
        );
      })}
    </div>
  );
}
