import { Act } from "@/components/hr/Act";
import { Card } from "@/components/hr/Fields";
import { RequestLine } from "@/components/hr/MoreParts";
import { answerTeamRequest } from "@/app/team/hr/more-actions";
import type { Me } from "@/lib/hr/me";
import { listRequests, orEmpty } from "@/lib/hr/more";
import { waitsFor } from "@/lib/hr/team";

/** Money and letters are between the person and the director: a manager is not shown them. */
const MANAGERS = new Set(["correction", "permission", "overtime"]);

/** My direct reports' requests that are not leaves; nothing at all when there are none. */
export async function TeamAsks({ me, past }: { me: Me; past?: boolean }) {
  const names = new Map(me.reports.map((p) => [p.id, p.name]));
  const all = (await orEmpty(listRequests)).filter((r) => names.has(r.employeeId) && MANAGERS.has(r.kind));
  const mine = all.filter((r) => r.status === "Pending" && waitsFor(r, me.people)?.id === me.person.id);
  const rest = past ? all.filter((r) => !mine.includes(r)).slice(0, 60) : [];
  return (
    <>
      {mine.length ? (
        <Card title={`حضور وأوفرتايم مستني ردّك (${mine.length})`}>
          <div className="e-lines">
            {mine.map((r) => (
              <RequestLine key={r.id} r={r} name={names.get(r.employeeId)}>
                <Act
                  action={answerTeamRequest}
                  hidden={{ id: r.id }}
                  className="h-answer"
                  buttons={[
                    { label: "وافق", name: "answer", value: "yes" },
                    { label: "ارفض", name: "answer", value: "no", outline: true },
                  ]}
                >
                  <input name="reply" className="field a-email" placeholder="السبب (لازم لو هترفض)" aria-label="السبب" dir="auto" />
                </Act>
              </RequestLine>
            ))}
          </div>
        </Card>
      ) : null}
      {rest.length ? (
        <Card title="حضور وأوفرتايم فات">
          <div className="e-lines">
            {rest.map((r) => (
              <RequestLine key={r.id} r={r} name={names.get(r.employeeId)} waiting="الإدارة" />
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}
