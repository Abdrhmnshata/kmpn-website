import "server-only";
import { unstable_cache } from "next/cache";
import { videoSource } from "./meta";

/**
 * Meta's own link to a video's file, kept for a few hours. Meta answers the
 * whole app about 200 such questions an hour and one video can take four of
 * them, so asking on every play stops the videos for everyone.
 */

const KEEP_S = 3 * 60 * 60;
/** A link that does not say when it ends is trusted this long. */
const UNSAID_MS = 60 * 60 * 1000;
/** A link about to end is asked for again. */
const LEFT_MS = 10 * 60 * 1000;

/** When a link of Meta's stops working: its `oe`, seconds in hex. */
export function endsAt(url: string, now = Date.now()): number {
  const oe = new URL(url).searchParams.get("oe") ?? "";
  return /^[0-9a-f]{8}$/i.test(oe) ? parseInt(oe, 16) * 1000 : now + UNSAID_MS;
}

/** Where a video can be played from now. Throws when Meta does not say; that is never kept. */
export async function videoLink(videoId: string): Promise<string> {
  const ask = async () => {
    const { url } = await videoSource(videoId);
    if (!url) throw new Error("no link to the file");
    return { url, until: endsAt(url) };
  };
  const kept = await unstable_cache(ask, ["creative-video-v1", videoId], { revalidate: KEEP_S })();
  // An old entry is handed out once more while Next renews it.
  return kept.until > Date.now() + LEFT_MS ? kept.url : (await ask()).url;
}
