import "server-only";
import { createHash } from "node:crypto";
import { MetaError, fetchAds, fetchCover, fetchInsights, libraryLengths, videoLength, type InsightDay } from "./meta";
import { store, type AdStub, type Store } from "./store";
import { addDays, daysBetween, todayIn, type Account, type Ad } from "./types";

/**
 * Brings an ad account's days from Meta into the store.
 *
 *   newest first   today so far, and the last days again every time, because
 *                  Meta keeps adding purchases to a day for a week after it;
 *   then older     history is filled backwards, a stretch at a time, to the
 *                  account's first day;
 *   then covers    each creative's image is copied once;
 *   then lengths   each video's, for its card, a few at a time.
 *
 * Every stretch is saved before the next one starts, so a sync that runs out
 * of time (`deadline`) goes on from there the next time.
 */

/** Meta's default attribution is 7 days after the click: days this recent still change. Today is one of them. */
const REREAD_DAYS = 9;
/** One request's stretch of days. */
const STRETCH = 14;
/** A new stretch needs this much time left. */
const ROOM_MS = 18_000;
const COVER_MS = 6_000;
const FRESH_MS = 30 * 60 * 1000;
/** Videos asked about one by one in a run: each counts against the hour's limit that playing them needs too. */
const LENGTH_ASKS = 15;

export type SyncResult = {
  ok: boolean;
  /** Older days or covers are still to come: run it again. */
  more: boolean;
  reason?: "busy" | MetaError["reason"];
};

const chunk = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** The days of a stretch, halved for as long as Meta says it is too much for one answer. */
async function readDays(metaId: string, from: string, to: string): Promise<InsightDay[]> {
  try {
    return await fetchInsights(metaId, from, to);
  } catch (err) {
    const days = daysBetween(from, to);
    if (!(err instanceof MetaError) || err.reason !== "too-much" || days < 2) throw err;
    const middle = addDays(from, Math.floor(days / 2) - 1);
    return [...(await readDays(metaId, from, middle)), ...(await readDays(metaId, addDays(middle, 1), to))];
  }
}

/** Saves a stretch: the ads first (days point at them), then each ad's days. */
async function saveStretch(db: Store, account: Account, from: string, to: string): Promise<string[]> {
  const rows = await readDays(account.metaId, from, to);
  // A renamed ad comes back under its latest name on every day; the last row wins.
  const stubs = new Map<string, AdStub>();
  for (const r of rows) {
    stubs.set(r.adId, { adId: r.adId, name: r.name, campaign: r.campaign, adset: r.adset, objective: r.objective });
  }
  await db.saveStubs(account.id, [...stubs.values()]);
  await db.saveDays(
    account.id,
    rows.map((r) => ({ adId: r.adId, day: r.day, ...r.totals })),
  );
  return [...stubs.keys()];
}

const coverPath = (account: Account, key: string, type: string) => {
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : type === "image/gif" ? "gif" : "jpg";
  return `${account.id}/${createHash("sha1").update(key).digest("hex")}.${ext}`;
};

/** Status, creative and covers of these ads: which were asked for, and whether some wait for the next time. */
async function saveDetails(db: Store, account: Account, ids: string[], deadline: number) {
  const covers = new Map<string, string | null>();
  const asked: string[] = [];
  for (const part of chunk(ids, 50)) {
    if (asked.length && Date.now() > deadline - COVER_MS) return { asked, left: true };
    asked.push(...part);
    const ads = await fetchAds(account.metaId, part);
    await db.saveAds(
      account.id,
      ads.map((a) => ({
        adId: a.adId,
        status: a.status,
        launched: a.launched,
        creativeKey: a.creativeKey,
        format: a.format,
        videoId: a.videoId,
        headline: a.headline,
        body: a.body,
        previewUrl: a.previewUrl,
      })),
    );
    await db.saveLandings(account.id, ads.map(({ adId, landing }) => ({ adId, landing })));
    for (const a of ads) if (!covers.get(a.creativeKey)) covers.set(a.creativeKey, a.cover);
  }
  if (!covers.size) return { asked, left: false };

  const held = await db.ads(account.id);
  const have = new Map<string, string>();
  for (const a of held) if (a.thumb) have.set(a.creativeKey, a.thumb);
  const wanting = new Set(held.filter((a) => !a.thumb && covers.has(a.creativeKey)).map((a) => a.creativeKey));
  for (const part of chunk([...wanting], 6)) {
    if (Date.now() > deadline - COVER_MS) return { asked, left: true };
    await Promise.all(
      part.map(async (key) => {
        // Another ad with the same creative already has it.
        const same = have.get(key);
        if (same) return db.saveThumb(account.id, key, same);
        const url = covers.get(key);
        try {
          const image = url ? await fetchCover(url) : null;
          const file = image ? coverPath(account, key, image.type) : "";
          if (image) await db.putMedia(file, image.bytes, image.type);
          await db.saveThumb(account.id, key, file);
        } catch (err) {
          // One cover is not worth the sync; '' is tried again with the next day's.
          console.error(`[creative:${account.slug}] cover:`, err instanceof Error ? err.message : err);
          await db.saveThumb(account.id, key, "");
        }
      }),
    );
  }
  return { asked, left: false };
}

export async function syncAccount(account: Account, deadline: number): Promise<SyncResult> {
  const db = store();
  if (!(await db.lock(account.id))) return { ok: false, more: false, reason: "busy" };
  try {
    const last = todayIn(account.timezone);
    let { loadedFrom, syncedTo } = account;
    const seen = new Set<string>();
    const room = () => Date.now() < deadline - ROOM_MS;

    // 1. The newest days, unless they were read minutes ago (a history still loading runs this over and over).
    const fresh = syncedTo === last && Date.now() - Date.parse(account.lastSyncAt ?? "1970-01-01") < FRESH_MS;
    if (last >= account.firstDay && !fresh) {
      const clamp = (d: string) => (d < account.firstDay ? account.firstDay : d);
      // Never leaves a gap: after a long pause it starts where the last sync ended.
      let from = clamp(syncedTo ? addDays(syncedTo < last ? syncedTo : last, 1 - REREAD_DAYS) : addDays(last, 1 - STRETCH));
      while (from <= last && (seen.size === 0 || room())) {
        const end = addDays(from, STRETCH - 1);
        const to = end < last ? end : last;
        for (const id of await saveStretch(db, account, from, to)) seen.add(id);
        loadedFrom = loadedFrom && loadedFrom < from ? loadedFrom : from;
        syncedTo = to;
        await db.patchAccount(account.id, { loadedFrom, syncedTo });
        from = addDays(to, 1);
      }
    }
    const caughtUp = last < account.firstDay || syncedTo === last;

    // 2. Older days, backwards.
    while (caughtUp && loadedFrom && loadedFrom > account.firstDay && room()) {
      const to = addDays(loadedFrom, -1);
      const start = addDays(to, 1 - STRETCH);
      const from = start < account.firstDay ? account.firstDay : start;
      for (const id of await saveStretch(db, account, from, to)) seen.add(id);
      loadedFrom = from;
      await db.patchAccount(account.id, { loadedFrom });
    }

    // 3. Details of the ads just seen, of those still marked active, and of any not read yet.
    const held = await db.ads(account.id);
    const due = held
      .filter((a) => seen.has(a.adId) || (!fresh && a.status === "ACTIVE") || a.creativeKey === "" || a.thumb === null || a.landing === null)
      .map((a) => a.adId);
    const { asked, left } = await saveDetails(db, account, due, deadline);
    await settleMissing(db, account, asked);

    // The time shown with the numbers is when their newest days were read, not when this only filled in the rest.
    await db.patchAccount(account.id, { ...(fresh ? {} : { lastSyncAt: new Date().toISOString() }), lastError: "" });
    // Nice to have on a card, never a reason for the sync to fail.
    if (room()) {
      await fillLengths(db, account, held, deadline).catch((err) =>
        console.error(`[creative:${account.slug}] lengths:`, err instanceof Error ? err.message : err),
      );
    }
    const history = Boolean(loadedFrom && loadedFrom > account.firstDay);
    return { ok: true, more: !caughtUp || history || left };
  } catch (err) {
    const reason = err instanceof MetaError ? err.reason : "failed";
    console.error(`[creative:${account.slug}] sync:`, err instanceof Error ? err.message : err);
    await db.patchAccount(account.id, { lastError: reason }).catch(() => {});
    return { ok: false, more: false, reason };
  } finally {
    await db.unlock(account.id).catch(() => {});
  }
}

/**
 * The videos' lengths. One known from another ad is reused, the account's
 * library is read when many are missing, and the rest are asked for one by
 * one: any of them, so a video Meta keeps to itself never holds up the others.
 */
async function fillLengths(db: Store, account: Account, before: Ad[], deadline: number) {
  const ads = (await db.ads(account.id)).filter((a) => a.videoId !== null) as (Ad & { videoId: string })[];
  // The length held for an ad that has since been given another video is the old one's.
  const was = new Map(before.map((a) => [a.adId, a.videoId]));
  const known = new Map<string, number>();
  for (const a of ads) if (a.videoLength && was.get(a.adId) === a.videoId) known.set(a.videoId, a.videoLength);
  const missing = () => [...new Set(ads.map((a) => a.videoId))].filter((id) => !known.has(id));

  if (missing().length > LENGTH_ASKS) {
    const library = await libraryLengths(account.metaId).catch((err) => {
      console.error(`[creative:${account.slug}] video library:`, err instanceof Error ? err.message : err);
      return new Map<string, number>();
    });
    for (const id of missing()) {
      const length = library.get(id);
      if (length) known.set(id, length);
    }
  }
  const some = missing()
    .map((id) => ({ id, at: Math.random() }))
    .sort((a, b) => a.at - b.at)
    .slice(0, LENGTH_ASKS);
  let limited = false;
  for (const part of chunk(some, 5)) {
    if (limited || Date.now() > deadline - COVER_MS) break;
    await Promise.all(
      part.map(async ({ id }) => {
        try {
          const length = await videoLength(id);
          if (length) known.set(id, length);
        } catch (err) {
          if (err instanceof MetaError && err.reason === "limit") limited = true;
        }
      }),
    );
  }

  const changed = ads
    .map((a) => ({ adId: a.adId, videoLength: known.get(a.videoId) ?? null, held: a.videoLength }))
    .filter((a) => a.videoLength !== a.held)
    .map(({ adId, videoLength }) => ({ adId, videoLength }));
  if (changed.length) await db.saveLengths(account.id, changed);
}

/** Ads that Meta no longer hands out: counted on their own, and not asked for again. */
async function settleMissing(db: Store, account: Account, asked: string[]) {
  const ids = new Set(asked);
  const held = (await db.ads(account.id)).filter((a) => ids.has(a.adId));
  const noLanding = held.filter((a) => a.landing === null).map((a) => ({ adId: a.adId, landing: "" }));
  if (noLanding.length) await db.saveLandings(account.id, noLanding);
  const lost = held.filter((a) => a.creativeKey === "");
  if (!lost.length) return;
  await db.saveAds(
    account.id,
    lost.map((a) => ({
      adId: a.adId,
      status: "",
      launched: a.launched,
      creativeKey: `ad:${a.adId}`,
      format: a.format,
      videoId: a.videoId,
      headline: a.headline,
      body: a.body,
      previewUrl: a.previewUrl,
    })),
  );
  for (const a of lost) await db.saveThumb(account.id, `ad:${a.adId}`, "");
}

/** The hourly run: every active account, the one that waited longest first. */
export async function syncAll(deadline: number) {
  const accounts = (await store().accounts())
    .filter((a) => a.active)
    .sort((a, b) => (a.lastSyncAt ?? "").localeCompare(b.lastSyncAt ?? ""));
  const done: { slug: string; ok: boolean; more: boolean; reason?: string }[] = [];
  for (const account of accounts) {
    if (Date.now() > deadline - ROOM_MS) break;
    done.push({ slug: account.slug, ...(await syncAccount(account, deadline)) });
  }
  return { accounts: accounts.length, done };
}
