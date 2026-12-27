import type { Registry } from "@/lib/solutions/registry";
import { SolutionsBoard, type Sharing } from "./SolutionsBoard";
import { TeamAccess, type Access } from "./TeamAccess";

/** The director's tab: who on the team sees what, and every solution with who it is shared with. */
export function ManageView({ registry, sharing, access }: { registry: Registry; sharing?: Sharing; access: Access | null }) {
  return (
    <div className="sl-manage">
      <section className="sl-all" aria-labelledby="sl-team-title">
        <header>
          <h2 id="sl-team-title" className="sl-h2">
            مين في الفريق يشوف إيه
          </h2>
          <p className="p-meta">علّم على الحل يظهر تاب عنده على طول. اللي مش متعلّم عليه مش بيظهرله، حتى لو معاه اللينك.</p>
        </header>
        {access ? (
          <TeamAccess access={access} />
        ) : (
          <p role="alert" className="p-notice p-notice-err">
            ماقدرناش نقرا الفريق دلوقتي. حدّث الصفحة بعد دقيقة.
          </p>
        )}
      </section>

      <section className="sl-all" aria-labelledby="sl-all-title">
        <header>
          <h2 id="sl-all-title" className="sl-h2">
            الحلول ومشاركتها مع العملاء
          </h2>
          <p className="p-meta">القايمة من «KMPN Tech Solutions» في نوشن. الحل يظهر للفريق والعملاء لما تاج Portal بتاعه يبقى Active.</p>
        </header>
        {registry.problem === "setup" ? (
          <div className="p-banner">
            <strong>القايمة محتاجة ربط بنوشن مرة واحدة.</strong> افتح «KMPN Tech Solutions» في نوشن ← ••• ← Connections ← ضيف <bdi>KMPN Portal</bdi>.
          </div>
        ) : registry.problem === "unread" ? (
          <p role="alert" className="p-notice p-notice-err">
            ماقدرناش نقرا الحلول من نوشن دلوقتي. حدّث الصفحة بعد دقيقة.
          </p>
        ) : (
          <SolutionsBoard solutions={registry.solutions} sharing={sharing} />
        )}
      </section>
    </div>
  );
}
