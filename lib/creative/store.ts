import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { localStore } from "./local";
import { NUMBERS, zero, type Account, type Ad, type DayTotals, type Totals } from "./types";

/**
 * Where creative reporting keeps its data: Supabase
 * (supabase/migrations/0005_creative_reporting.sql), or files under
 * .data/creative while developing without the service-role key. Nothing here
 * checks who is asking: the pages, actions and routes do.
 */

export type NewAccount = Pick<Account, "slug" | "name" | "metaId" | "currency" | "timezone" | "target" | "floor" | "firstDay" | "customerId">;
export type AccountPatch = Partial<
  Pick<Account, "name" | "target" | "floor" | "customerId" | "active" | "loadedFrom" | "syncedTo" | "lastSyncAt" | "lastError">
>;
/** What an insights row says about its ad, before its creative is read. */
export type AdStub = Pick<Ad, "adId" | "name" | "campaign" | "adset" | "objective">;
export type AdPatch = Pick<
  Ad,
  "adId" | "status" | "launched" | "creativeKey" | "format" | "videoId" | "headline" | "body" | "previewUrl"
>;
export type DayRow = Totals & { adId: string; day: string };

export type Store = {
  accounts(): Promise<Account[]>;
  addAccount(a: NewAccount): Promise<Account>;
  patchAccount(id: string, patch: AccountPatch): Promise<void>;
  /** Takes the account for one sync; false when another sync has it. */
  lock(id: string): Promise<boolean>;
  unlock(id: string): Promise<void>;
  ads(accountId: string): Promise<Ad[]>;
  /** The Meta video an ad plays, when the ad is here and has one. */
  videoOf(adId: string): Promise<{ videoId: string; accountId: string } | null>;
  totals(accountId: string, from: string, to: string): Promise<Map<string, Totals>>;
  daily(accountId: string, from: string, to: string, adIds?: string[]): Promise<DayTotals[]>;
  saveStubs(accountId: string, ads: AdStub[]): Promise<void>;
  saveAds(accountId: string, ads: AdPatch[]): Promise<void>;
  saveDays(accountId: string, rows: DayRow[]): Promise<void>;
  /** Only the length of each ad's video. */
  saveLengths(accountId: string, ads: Pick<Ad, "adId" | "videoLength">[]): Promise<void>;
  /** Only the page each ad opens; does nothing until 0011_ad_landing.sql is run. */
  saveLandings(accountId: string, ads: { adId: string; landing: string }[]): Promise<void>;
  /** Sets the cover of every ad that shows this creative. */
  saveThumb(accountId: string, creativeKey: string, path: string): Promise<void>;
  putMedia(path: string, bytes: Uint8Array, type: string): Promise<void>;
  /** Addresses the browser can load the covers from, by path; they end after an hour. */
  mediaUrls(paths: string[]): Promise<Map<string, string>>;
};

export type StoreReason = "setup" | "duplicate" | "failed";
export class StoreError extends Error {
  constructor(
    readonly reason: StoreReason,
    message: string,
  ) {
    super(message);
  }
}

/** A sync that has not said anything for this long is taken to have died. */
export const LOCK_MS = 3 * 60 * 1000;

/* ---------------------------------------------------------- supabase ---- */

/** PostgREST and Postgres for "no such table / function": the migration has not been run. */
const MISSING = new Set(["PGRST205", "PGRST202", "42P01", "42883", "42703"]);
/** A column that is not there yet, as Postgres and PostgREST say it. */
const NO_COLUMN = new Set(["42703", "PGRST204"]);
const BUCKET = "creative-media";
const URL_SECONDS = 3600;

type DbError = { code?: string; message: string };
function fail(e: DbError): never {
  if (MISSING.has(e.code ?? "")) throw new StoreError("setup", e.message);
  if (e.code === "23505") throw new StoreError("duplicate", e.message);
  throw new StoreError("failed", `${e.code ?? ""} ${e.message}`);
}

type AccountRow = {
  id: string;
  slug: string;
  name: string;
  meta_id: string;
  currency: string;
  timezone: string;
  target_roas: number | null;
  floor_roas: number | null;
  active: boolean;
  first_day: string;
  loaded_from: string | null;
  synced_to: string | null;
  last_sync_at: string | null;
  last_error: string;
  customer_id: string | null;
};
const ACCOUNT =
  "id, slug, name, meta_id, currency, timezone, target_roas, floor_roas, active, first_day, loaded_from, synced_to, last_sync_at, last_error, customer_id";
const maybe = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const readAccount = (r: AccountRow): Account => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  metaId: r.meta_id,
  currency: r.currency,
  timezone: r.timezone,
  target: maybe(r.target_roas),
  floor: maybe(r.floor_roas),
  active: r.active,
  firstDay: r.first_day,
  loadedFrom: r.loaded_from,
  syncedTo: r.synced_to,
  lastSyncAt: r.last_sync_at,
  lastError: r.last_error,
  customerId: r.customer_id,
});

type AdRow = {
  ad_id: string;
  name: string;
  campaign: string;
  adset: string;
  objective: string;
  status: string;
  launched: string | null;
  creative_key: string;
  format: Ad["format"];
  video_id: string | null;
  video_length: number | null;
  headline: string;
  body: string;
  landing?: string | null;
  preview_url: string | null;
  thumb: string | null;
};
const AD =
  "ad_id, name, campaign, adset, objective, status, launched, creative_key, format, video_id, video_length, headline, body, preview_url, thumb";

const readTotals = (r: Record<string, unknown>): Totals => {
  const t = zero();
  for (const k of NUMBERS) t[k] = Number(r[k]) || 0;
  return t;
};

const chunks = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

function supabaseStore(db: NonNullable<ReturnType<typeof adminClient>>): Store {
  const upsert = async (table: string, rows: Record<string, unknown>[], onConflict: string) => {
    for (const part of chunks(rows, 500)) {
      const { error } = await db.from(table).upsert(part, { onConflict });
      if (error) fail(error);
    }
  };
  return {
    async accounts() {
      const { data, error } = await db.from("cr_accounts").select(ACCOUNT).order("name");
      if (error) fail(error);
      return (data as AccountRow[]).map(readAccount);
    },
    async addAccount(a) {
      const { data, error } = await db
        .from("cr_accounts")
        .insert({
          slug: a.slug,
          name: a.name,
          meta_id: a.metaId,
          currency: a.currency,
          timezone: a.timezone,
          target_roas: a.target,
          floor_roas: a.floor,
          first_day: a.firstDay,
          customer_id: a.customerId,
        })
        .select(ACCOUNT)
        .single();
      if (error) fail(error);
      return readAccount(data as AccountRow);
    },
    async patchAccount(id, p) {
      const row: Record<string, unknown> = {};
      if (p.name !== undefined) row.name = p.name;
      if (p.target !== undefined) row.target_roas = p.target;
      if (p.floor !== undefined) row.floor_roas = p.floor;
      if (p.customerId !== undefined) row.customer_id = p.customerId;
      if (p.active !== undefined) row.active = p.active;
      if (p.loadedFrom !== undefined) row.loaded_from = p.loadedFrom;
      if (p.syncedTo !== undefined) row.synced_to = p.syncedTo;
      if (p.lastSyncAt !== undefined) row.last_sync_at = p.lastSyncAt;
      if (p.lastError !== undefined) row.last_error = p.lastError;
      const { error } = await db.from("cr_accounts").update(row).eq("id", id);
      if (error) fail(error);
    },
    async lock(id) {
      const stale = new Date(Date.now() - LOCK_MS).toISOString();
      const { data, error } = await db
        .from("cr_accounts")
        .update({ sync_started_at: new Date().toISOString() })
        .eq("id", id)
        .or(`sync_started_at.is.null,sync_started_at.lt."${stale}"`)
        .select("id");
      if (error) fail(error);
      return data.length > 0;
    },
    async unlock(id) {
      const { error } = await db.from("cr_accounts").update({ sync_started_at: null }).eq("id", id);
      if (error) fail(error);
    },
    async ads(accountId) {
      const out: Ad[] = [];
      let columns = `${AD}, landing`;
      for (let from = 0; ; ) {
        const { data, error } = await db
          .from("cr_ads")
          .select(columns)
          .eq("account_id", accountId)
          .order("ad_id")
          .range(from, from + 999);
        // Before 0011_ad_landing.sql is run: the reports work without their landing pages.
        if (error && NO_COLUMN.has(error.code) && columns !== AD) {
          columns = AD;
          continue;
        }
        if (error) fail(error);
        for (const r of data as unknown as AdRow[]) {
          out.push({
            adId: r.ad_id,
            name: r.name,
            campaign: r.campaign,
            adset: r.adset,
            objective: r.objective,
            status: r.status,
            launched: r.launched,
            creativeKey: r.creative_key,
            format: r.format,
            videoId: r.video_id,
            videoLength: maybe(r.video_length),
            headline: r.headline,
            body: r.body,
            landing: r.landing === undefined ? "" : r.landing,
            previewUrl: r.preview_url,
            thumb: r.thumb,
          });
        }
        if (data.length < 1000) return out;
        from += 1000;
      }
    },
    async videoOf(adId) {
      const { data, error } = await db.from("cr_ads").select("video_id, account_id").eq("ad_id", adId).maybeSingle();
      if (error) fail(error);
      const row = data as { video_id: string | null; account_id: string } | null;
      return row?.video_id ? { videoId: row.video_id, accountId: row.account_id } : null;
    },
    async totals(accountId, from, to) {
      const { data, error } = await db.rpc("cr_totals", { p_account: accountId, p_from: from, p_to: to });
      if (error) fail(error);
      return new Map((data as (Record<string, unknown> & { ad_id: string })[]).map((r) => [r.ad_id, readTotals(r)]));
    },
    async daily(accountId, from, to, adIds) {
      const { data, error } = await db.rpc("cr_daily", {
        p_account: accountId,
        p_from: from,
        p_to: to,
        p_ads: adIds ?? null,
      });
      if (error) fail(error);
      return (data as (Record<string, unknown> & { day: string })[]).map((r) => ({ day: r.day, ...readTotals(r) }));
    },
    saveStubs: (accountId, ads) =>
      upsert(
        "cr_ads",
        ads.map((a) => ({
          ad_id: a.adId,
          account_id: accountId,
          name: a.name,
          campaign: a.campaign,
          adset: a.adset,
          objective: a.objective,
        })),
        "ad_id",
      ),
    saveAds: (accountId, ads) =>
      upsert(
        "cr_ads",
        ads.map((a) => ({
          ad_id: a.adId,
          account_id: accountId,
          status: a.status,
          launched: a.launched,
          creative_key: a.creativeKey,
          format: a.format,
          video_id: a.videoId,
          headline: a.headline,
          body: a.body,
          preview_url: a.previewUrl,
          updated_at: new Date().toISOString(),
        })),
        "ad_id",
      ),
    saveDays: (accountId, rows) =>
      upsert(
        "cr_days",
        rows.map(({ adId, day, ...t }) => ({ ad_id: adId, account_id: accountId, day, ...t })),
        "ad_id,day",
      ),
    saveLengths: (accountId, ads) =>
      upsert(
        "cr_ads",
        ads.map((a) => ({ ad_id: a.adId, account_id: accountId, video_length: a.videoLength })),
        "ad_id",
      ),
    async saveLandings(accountId, ads) {
      const rows = ads.map((a) => ({ ad_id: a.adId, account_id: accountId, landing: a.landing }));
      for (const part of chunks(rows, 500)) {
        const { error } = await db.from("cr_ads").upsert(part, { onConflict: "ad_id" });
        if (error && NO_COLUMN.has(error.code)) return;
        if (error) fail(error);
      }
    },
    async saveThumb(accountId, key, path) {
      const { error } = await db
        .from("cr_ads")
        .update({ thumb: path })
        .eq("account_id", accountId)
        .eq("creative_key", key);
      if (error) fail(error);
    },
    async putMedia(path, bytes, type) {
      const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: true });
      if (error) throw new StoreError("failed", error.message);
    },
    async mediaUrls(paths) {
      const out = new Map<string, string>();
      for (const part of chunks([...new Set(paths)], 200)) {
        const { data, error } = await db.storage.from(BUCKET).createSignedUrls(part, URL_SECONDS);
        // A report without covers is still a report.
        if (error) {
          console.error("[creative] covers:", error.message);
          continue;
        }
        for (const d of data) if (d.path && d.signedUrl) out.set(d.path, d.signedUrl);
      }
      return out;
    },
  };
}

/* -------------------------------------------------------------- pick ---- */

export function store(): Store {
  const db = adminClient();
  if (db) return supabaseStore(db);
  if (process.env.NODE_ENV !== "production") return localStore();
  throw new StoreError("setup", "SUPABASE_SERVICE_ROLE_KEY is not set");
}
