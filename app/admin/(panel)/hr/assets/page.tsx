import { Empty, Status } from "@/components/portal/Bits";
import { Act } from "@/components/hr/Act";
import { Card, Fold, In, NeedsMore, Pick } from "@/components/hr/Fields";
import { handAsset, saveAssetForm } from "@/app/admin/hr-more-actions";
import { requireAdmin } from "@/lib/admin/auth";
import { isCurrent } from "@/lib/hr/data";
import { ASSET_STATUS, fullDate } from "@/lib/hr/labels";
import { listAssets, listMoves, moreReady, type Asset } from "@/lib/hr/more";
import { listPeople } from "@/lib/hr/store";
import { today } from "@/lib/hr/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "الأصول · الموارد البشرية" };

function AssetForm({ a }: { a?: Asset }) {
  return (
    <Act action={saveAssetForm} hidden={a ? { id: a.id } : {}} buttons={[{ label: a ? "احفظ" : "ضيف الأصل", outline: Boolean(a) }]} reset={!a}>
      <div className="h-fields">
        <In label="الاسم" name="name" defaultValue={a?.name} required dir="auto" />
        <In label="النوع" name="kind" defaultValue={a?.kind} dir="auto" placeholder="لابتوب، كاميرا، موبايل…" />
        <In label="الماركة" name="brand" defaultValue={a?.brand} dir="auto" />
        <In label="الموديل" name="model" defaultValue={a?.model} dir="auto" />
        <In label="الرقم التسلسلي" name="serial" defaultValue={a?.serial} dir="ltr" />
        <In label="اتشترى يوم" name="bought" type="date" defaultValue={a?.bought ?? ""} />
        {a?.status === "Assigned" ? null : (
          <Pick label="الحالة" name="status" defaultValue={a?.status ?? "Available"} options={(["Available", "Repair", "Retired"] as const).map((s) => [s, ASSET_STATUS[s][0]] as const)} />
        )}
        <In label="ملاحظات" name="notes" defaultValue={a?.notes} wide dir="auto" />
      </div>
    </Act>
  );
}

/** The company's things: what there is, who has it, and who had it. */
export default async function HrAssetsPage() {
  await requireAdmin();
  if (!(await moreReady())) return <NeedsMore />;
  const [assets, moves, people] = await Promise.all([listAssets(), listMoves(), listPeople()]);
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? "—";
  const current = people.filter(isCurrent).map((p) => [p.id, p.name] as const);
  return (
    <>
      <Fold title="+ ضيف أصل" open={!assets.length}>
        <AssetForm />
      </Fold>
      <Card title={`الأصول (${assets.length})`}>
        {assets.length ? (
          <div className="e-lines">
            {assets.map((a) => {
              const past = moves.filter((m) => m.assetId === a.id);
              const open = past.find((m) => !m.returned);
              const [label, tone] = ASSET_STATUS[a.status];
              return (
                <details key={a.id} className="h-asset">
                  <summary className="e-line h-asset-line">
                    <span className="e-line-main">
                      <strong>{a.name}</strong>
                      <span className="p-meta">
                        {[a.kind, a.brand, a.model].filter(Boolean).join(" · ")}
                        {a.serial ? (
                          <>
                            {" "}
                            {a.kind || a.brand || a.model ? "· " : ""}
                            <bdi>{a.serial}</bdi>
                          </>
                        ) : null}
                      </span>
                    </span>
                    <Status label={open ? `مع ${name(open.employeeId)}` : label} tone={tone} />
                  </summary>
                  <div className="h-edit">
                    {open ? (
                      <Act action={handAsset} hidden={{ asset: a.id }} buttons={[{ label: "استلمته منه", name: "answer", value: "back" }]}>
                        <div className="h-fields">
                          <In label="رجع يوم" name="day" type="date" defaultValue={today()} min={open.given} />
                          <In label="حالته" name="note" dir="auto" placeholder="اختياري" />
                        </div>
                      </Act>
                    ) : a.status === "Available" ? (
                      <Act action={handAsset} hidden={{ asset: a.id }} buttons={[{ label: "سلّمه" }]}>
                        <div className="h-fields">
                          <Pick label="لـ" name="employee" options={current} empty="اختار…" defaultValue="" required />
                          <In label="يوم" name="day" type="date" defaultValue={today()} />
                          <In label="ملاحظة" name="note" dir="auto" placeholder="اختياري" />
                        </div>
                      </Act>
                    ) : null}
                    {past.length ? (
                      <ul className="hx-lines">
                        {past.map((m) => (
                          <li key={m.id}>
                            <span>
                              {name(m.employeeId)}
                              {m.note ? <span className="p-meta"> · {m.note}</span> : null}
                            </span>
                            <span className="p-meta">
                              {fullDate(m.given)} لحد {m.returned ? fullDate(m.returned) : "دلوقتي"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <AssetForm a={a} />
                  </div>
                </details>
              );
            })}
          </div>
        ) : (
          <Empty>لسه مفيش أصول متسجّلة.</Empty>
        )}
      </Card>
    </>
  );
}
