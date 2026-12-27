import { isTeamMember } from "@/lib/admin/auth";
import { videoSource } from "@/lib/creative/meta";
import { store } from "@/lib/creative/store";

/**
 * Plays an ad's video for KMPN's team: Meta's own link to the file ends
 * within hours, so it is asked for when the video is opened. Only videos of
 * ads that are in the report can be asked for.
 */
export const dynamic = "force-dynamic";
const notFound = () => new Response("Not found", { status: 404 });

export async function GET(_: Request, { params }: { params: Promise<{ ad: string }> }) {
  const { ad } = await params;
  if (!/^\d{1,30}$/.test(ad) || !(await isTeamMember())) return notFound();
  try {
    const id = await store().videoOf(ad);
    const url = id ? (await videoSource(id)).url : null;
    if (!url) return notFound();
    return new Response(null, { status: 302, headers: { location: url, "cache-control": "private, max-age=600" } });
  } catch (err) {
    console.error("[creative] video:", err instanceof Error ? err.message : err);
    return notFound();
  }
}
