import Link from "next/link";
import { Header } from "@/components/Header";

/** The activity log in the team's frame; each page checks who may open it. */
export default function TeamActivityLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="page">
      <Header ctaHref="/contact" />
      <main className="container" style={{ paddingBlock: "48px 96px" }}>
        <Link href="/team" prefetch={false} className="p-link a-back">
          → بوابات العملاء
        </Link>
        <div className="portal-main">{children}</div>
      </main>
    </div>
  );
}
