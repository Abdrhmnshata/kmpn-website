import { DeliveriesPage, type DeliveriesSearch } from "@/components/portal/DeliveriesPage";

export const metadata = { title: "التسليمات · بوابة العملاء" };

/** The client's first tab of «التسليمات» (whatever they have), or the one in ?d=. */
export default function Page({ searchParams }: { searchParams: Promise<DeliveriesSearch> }) {
  return <DeliveriesPage searchParams={searchParams} />;
}
