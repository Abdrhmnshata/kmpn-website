import { notFound } from "next/navigation";
import { ManageView } from "@/components/solutions/ManageView";
import { TABS, clientHref, listSolutions } from "@/lib/solutions/registry";

const noShare = async () => {
  "use server";
  return { error: "معاينة: مفيش حاجة بتتحفظ." };
};
const noGive = async () => {
  "use server";
  return true;
};

/** Local preview of the director's tab: the real list from Notion, made-up people and clients; it saves nothing. */
export default async function ManagePreview() {
  if (process.env.NODE_ENV === "production") notFound();
  const registry = await listSolutions();
  const possible = registry.solutions.filter((s) => clientHref(s)).map((s) => s.id);
  const named = (what: string) => ["أ", "ب", "ج", "د"].map((n, i) => ({ id: String(i), name: `${what} تجريبي ${n}`, email: `sample${i}@example.com` }));
  return (
    <ManageView
      registry={registry}
      sharing={{ action: noShare, clients: named("عميل"), shared: possible[0] ? { [possible[0]]: ["0"] } : {}, possible }}
      access={{
        members: named("زميل"),
        tabs: TABS.map(({ id, label }) => ({ id, label, off: !registry.solutions.find((s) => s.id === id)?.onPortal })),
        given: [`${TABS[0].id} 0`, `${TABS[1].id} 0`, `${TABS[0].id} 1`],
        set: noGive,
      }}
    />
  );
}
