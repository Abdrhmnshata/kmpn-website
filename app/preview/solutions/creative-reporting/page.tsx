import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountsView } from "@/components/creative/AccountsView";
import { loadAccounts } from "@/lib/creative/report";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "معاينة Creative reporting", robots: { index: false } };

/** Local preview (see ../page.tsx). */
export default async function CreativeAccountsPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AccountsView accounts={await loadAccounts()} home="/preview/solutions" banner={<p className="p-preview">معاينة على جهازك، مش على الموقع.</p>} />
  );
}
