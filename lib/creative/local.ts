import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { DayRow, Store } from "./store";
import { addTo, zero, type Account, type Ad, type DayTotals, type Totals } from "./types";

/**
 * Creative reporting's data as files in .data/creative (git-ignored: real
 * client numbers), for `next dev` on a machine without the service-role key.
 * Same answers as the Supabase store.
 */

export const LOCAL_DIR = path.join(process.cwd(), ".data", "creative");
const FILE = path.join(LOCAL_DIR, "store.json");

type Data = { accounts: Account[]; ads: Record<string, Ad[]>; days: Record<string, DayRow[]> };

async function read(): Promise<Data> {
  try {
    return JSON.parse(await readFile(FILE, "utf8")) as Data;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { accounts: [], ads: {}, days: {} };
    throw err;
  }
}

/** One change at a time, so two never write over each other. */
let queue: Promise<unknown> = Promise.resolve();
function change<T>(fn: (d: Data) => T): Promise<T> {
  const run = queue.then(async () => {
    const data = await read();
    const out = fn(data);
    await mkdir(LOCAL_DIR, { recursive: true });
    await writeFile(`${FILE}.tmp`, JSON.stringify(data));
    await rename(`${FILE}.tmp`, FILE);
    return out;
  });
  queue = run.catch(() => {});
  return run;
}

const locks = new Set<string>();

const BLANK: Omit<Ad, "adId"> = {
  name: "",
  campaign: "",
  adset: "",
  objective: "",
  status: "",
  launched: null,
  creativeKey: "",
  format: "image",
  videoId: null,
  videoLength: null,
  headline: "",
  body: "",
  landing: null,
  previewUrl: null,
  thumb: null,
};

function mergeAds(data: Data, accountId: string, list: (Partial<Ad> & { adId: string })[]) {
  const byId = new Map((data.ads[accountId] ?? []).map((a) => [a.adId, a]));
  for (const a of list) byId.set(a.adId, { ...BLANK, ...byId.get(a.adId), ...a });
  data.ads[accountId] = [...byId.values()];
}

export function localStore(): Store {
  return {
    accounts: async () => (await read()).accounts.sort((a, b) => a.name.localeCompare(b.name)),
    addAccount: (a) =>
      change((d) => {
        const row: Account = {
          ...a,
          id: randomUUID(),
          active: true,
          loadedFrom: null,
          syncedTo: null,
          lastSyncAt: null,
          lastError: "",
        };
        d.accounts.push(row);
        return row;
      }),
    patchAccount: (id, p) =>
      change((d) => {
        const row = d.accounts.find((x) => x.id === id);
        if (row) Object.assign(row, p);
      }),
    async lock(id) {
      if (locks.has(id)) return false;
      locks.add(id);
      return true;
    },
    async unlock(id) {
      locks.delete(id);
    },
    ads: async (id) => (await read()).ads[id] ?? [],
    async videoOf(adId) {
      for (const [accountId, ads] of Object.entries((await read()).ads)) {
        const videoId = ads.find((a) => a.adId === adId)?.videoId;
        if (videoId) return { videoId, accountId };
      }
      return null;
    },
    async totals(id, from, to) {
      const out = new Map<string, Totals>();
      for (const r of (await read()).days[id] ?? []) {
        if (r.day < from || r.day > to) continue;
        out.set(r.adId, addTo(out.get(r.adId) ?? zero(), r));
      }
      return out;
    },
    async daily(id, from, to, adIds) {
      const only = adIds ? new Set(adIds) : null;
      const out = new Map<string, DayTotals>();
      for (const r of (await read()).days[id] ?? []) {
        if (r.day < from || r.day > to || (only && !only.has(r.adId))) continue;
        const t = out.get(r.day) ?? { day: r.day, ...zero() };
        addTo(t, r);
        out.set(r.day, t);
      }
      return [...out.values()].sort((a, b) => a.day.localeCompare(b.day));
    },
    saveStubs: (id, ads) => change((d) => mergeAds(d, id, ads)),
    saveAds: (id, ads) => change((d) => mergeAds(d, id, ads)),
    saveLengths: (id, ads) => change((d) => mergeAds(d, id, ads)),
    saveLandings: (id, ads) => change((d) => mergeAds(d, id, ads)),
    saveDays: (id, rows) =>
      change((d) => {
        const byKey = new Map((d.days[id] ?? []).map((r) => [`${r.adId} ${r.day}`, r]));
        for (const r of rows) byKey.set(`${r.adId} ${r.day}`, r);
        d.days[id] = [...byKey.values()];
      }),
    saveThumb: (id, key, file) =>
      change((d) => {
        for (const a of d.ads[id] ?? []) if (a.creativeKey === key) a.thumb = file;
      }),
    async putMedia(file, bytes) {
      const to = path.join(LOCAL_DIR, "media", file);
      await mkdir(path.dirname(to), { recursive: true });
      await writeFile(to, bytes);
    },
    // Served by app/preview/solutions/media, which exists only under `next dev`.
    mediaUrls: async (paths) => new Map(paths.map((p) => [p, `/preview/solutions/media/${p}`])),
  };
}
