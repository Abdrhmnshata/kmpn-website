import { opensClients } from "@/lib/admin/auth";
import { performancePass } from "@/lib/performance/pass";
import { mayViewCustomers } from "@/lib/portal/viewer";
import { reportForPerformance } from "@/lib/reports/clients";

/**
 * A short pass to one client's performance report, for the frame that shows
 * it: the client's own confirmed account (when it was given the reports, and
 * once the report is open to that client), the director, and the team members
 * who open the clients' portals. Anyone else, and any other client, gets a 404.
 */
export async function POST(req: Request) {
  const client = new URL(req.url).searchParams.get("client") ?? "";
  const report = reportForPerformance(client);
  const allowed =
    report !== null &&
    ((report.performance!.live && (await mayViewCustomers(report.customerIds))) ||
      (await opensClients()) ||
      process.env.NODE_ENV !== "production");
  const pass = allowed ? performancePass(client) : null;
  return pass
    ? Response.json({ pass }, { headers: { "Cache-Control": "private, no-store" } })
    : new Response("Not found", { status: 404 });
}
