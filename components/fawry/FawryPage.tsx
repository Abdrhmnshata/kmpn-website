import type { Fawry } from "@/lib/fawry/data";
import { FawryBoard, type FawryActions } from "./FawryBoard";
import "@/components/creative/creative.css";

/** The dashboard under the team's tabs; the client's portal has its own heading. */
export function FawryPage({
  name,
  data,
  here,
  sheetUrl,
  actions,
}: {
  name: string;
  data: Fawry;
  here: string;
  sheetUrl?: string;
  actions?: FawryActions;
}) {
  return (
    <div className="cx">
      <header className="cx-head">
        <h1>{name}</h1>
      </header>
      <FawryBoard data={data} here={here} sheetUrl={sheetUrl} actions={actions} />
    </div>
  );
}
