import Link from "next/link";
import { Header } from "@/components/Header";
import type { Fawry } from "@/lib/fawry/data";
import { FawryBoard, type FawryActions } from "./FawryBoard";
import "@/components/creative/creative.css";

/** The team's page around the dashboard; the client's portal has its own frame. */
export function FawryPage({
  name,
  data,
  home,
  here,
  sheetUrl,
  actions,
  banner,
}: {
  name: string;
  data: Fawry;
  home: string;
  here: string;
  sheetUrl?: string;
  actions?: FawryActions;
  banner?: React.ReactNode;
}) {
  return (
    <div className="page">
      <Header ctaHref="/contact" />
      <main className="container cx">
        {banner}
        <nav className="cx-crumbs" aria-label="المسار">
          <Link href={home} prefetch={false}>
            حلول كامبين
          </Link>
        </nav>
        <header className="cx-head">
          <h1>أكواد فوري · {name}</h1>
        </header>
        <FawryBoard data={data} here={here} sheetUrl={sheetUrl} actions={actions} />
      </main>
    </div>
  );
}
