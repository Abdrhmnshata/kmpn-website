import { maySee } from "@/lib/solutions/team";
import { videoSource } from "@/lib/creative/meta";
import { store } from "@/lib/creative/store";
import { getProfile } from "@/lib/supabase/auth";
import { CREATIVE } from "@/lib/solutions/registry";
import { mayOpen } from "@/lib/solutions/shares";

/**
 * Plays an ad's video for whoever on KMPN's team has the report, and for a client the report is shared
 * with, their own ads only. Meta's own link to the file ends
 * within hours, so it is asked for when the video is opened. Only videos of
 * ads that are in the report can be asked for.
 */
export const dynamic = "force-dynamic";
const notFound = () => new Response("Not found", { status: 404 });

export async function GET(_: Request, { params }: { params: Promise<{ ad: string }> }) {
  const { ad } = await params;
  if (!/^\d{1,30}$/.test(ad) || !(await getProfile())) return notFound();
  try {
    const db = store();
    const video = await db.videoOf(ad);
    if (!video) return notFound();
    if (!(await maySee(CREATIVE))) {
      const account = (await db.accounts()).find((a) => a.id === video.accountId);
      if (!(await mayOpen(CREATIVE, account?.customerId ?? null))) return notFound();
    }
    const { url } = await videoSource(video.videoId);
    if (!url) return notFound();
    return new Response(null, { status: 302, headers: { location: url, "cache-control": "private, max-age=600" } });
  } catch (err) {
    console.error("[creative] video:", err instanceof Error ? err.message : err);
    return notFound();
  }
}
