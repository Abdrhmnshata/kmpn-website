import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClientBalance } from "@/components/fawry/ClientBalance";
import { ClientCodes } from "@/components/fawry/ClientCodes";
import { FawryPage } from "@/components/fawry/FawryPage";
import { plain, type CodeState, type NewCode, type WriteResult } from "@/lib/fawry/codes";
import { addCode, deleteCode, fawryAccounts, loadCodes, setCodeStatus, setCounted, setSafe } from "@/lib/fawry/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "معاينة أكواد فوري", robots: { index: false } };

const TEAM = { email: "team@example.test", name: "موظف كامبين" };
const CLIENT = { email: "client@example.test", name: "محاسب العميل" };

/** Never on the live site: these have no sign-in. */
async function open() {
  if (process.env.NODE_ENV === "production") notFound();
  const account = (await fawryAccounts())?.[0];
  if (!account) notFound();
  return account;
}
async function add(c: NewCode) {
  "use server";
  return addCode(await open(), { ...c, code: plain(c.code) }, TEAM);
}
async function status(id: number, to: CodeState) {
  "use server";
  return setCodeStatus(await open(), id, to, TEAM);
}
async function remove(id: number) {
  "use server";
  return deleteCode(await open(), id, TEAM);
}
async function safe(value: number | null) {
  "use server";
  return setSafe(await open(), value, TEAM);
}
async function counted(value: number | null) {
  "use server";
  return setCounted(await open(), value, TEAM);
}
async function pay(id: number, to: "Paid" | "Pending"): Promise<WriteResult> {
  "use server";
  return setCodeStatus(await open(), id, to, CLIENT, true);
}

/** Local preview (see ../page.tsx): both sides over .data/fawry.json. ?as=client is the client's. */
export default async function FawryPreview({ searchParams }: { searchParams: Promise<{ month?: string; as?: string }> }) {
  const account = await open();
  const { month, as } = await searchParams;
  if (as === "client") {
    return (
      <>
        <ClientBalance account={account} />
        <ClientCodes data={await loadCodes(account, month, CLIENT.email)} here="/preview/solutions/fawry?as=client" setStatus={pay} />
      </>
    );
  }
  return <FawryPage account={account} data={await loadCodes(account, month)} here="/preview/solutions/fawry" setSafe={safe} setCounted={counted} actions={{ add, status, remove }} />;
}
