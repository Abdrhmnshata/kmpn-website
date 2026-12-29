import { TeamPage } from "@/components/team/TeamPage";
import { opensClients, requireTeam } from "@/lib/admin/auth";
import { teamClients } from "@/lib/admin/data";

export const dynamic = "force-dynamic";

/** The team's way in. The clients' portals are listed only for who the director gave them to. */
export default async function TeamHome() {
  const me = await requireTeam("/team");
  if (!(await opensClients())) return <TeamPage name={me.firstName} clients="closed" />;
  const clients = await teamClients().catch((err) => {
    console.error("[team] clients:", err instanceof Error ? err.message : err);
    return null;
  });
  return <TeamPage name={me.firstName} clients={clients} />;
}
