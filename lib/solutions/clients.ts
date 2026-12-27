import "server-only";
import { adminSnapshot } from "@/lib/admin/data";

/** KMPN's clients to choose from, for the director's forms: id (32 hex digits) and name. */
export async function clientChoices(): Promise<{ id: string; name: string }[]> {
  const { clients } = await adminSnapshot({ signups: false, tickets: false });
  return clients.map((c) => ({ id: c.id.replace(/-/g, "").toLowerCase(), name: c.company }));
}
