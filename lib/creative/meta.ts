import "server-only";
import { NUMBERS, zero, type Format, type Totals } from "./types";

/**
 * Meta's Marketing API, read only. The token is a system user's with
 * `ads_read` (META_ACCESS_TOKEN, server-only), sent as a header so it never
 * sits in an address that a log could keep.
 */

const VERSION = process.env.META_API_VERSION?.trim() || "v27.0";
const BASE = `https://graph.facebook.com/${VERSION}`;
const TIMEOUT_MS = 25_000;

const token = () => process.env.META_ACCESS_TOKEN?.trim() ?? "";
export const isMetaConfigured = () => Boolean(token());

export type MetaReason = "setup" | "token" | "permission" | "limit" | "too-much" | "card" | "failed";

export class MetaError extends Error {
  constructor(
    readonly reason: MetaReason,
    message: string,
  ) {
    super(message);
  }
}

type GraphError = { message?: string; code?: number; error_subcode?: number; is_transient?: boolean };

const LIMIT_CODES = new Set([4, 17, 32, 613, 80000, 80003, 80004]);

function reasonOf(e: GraphError): MetaReason {
  if (e.code === 190 || e.code === 102) return "token";
  if (e.code === 10 || (e.code !== undefined && e.code >= 200 && e.code < 300)) return "permission";
  if (e.code !== undefined && LIMIT_CODES.has(e.code)) return "limit";
  if (e.error_subcode === 1487534 || /reduce the amount of data/i.test(e.message ?? "")) return "too-much";
  return "failed";
}

async function graph<T>(path: string, params: Record<string, string>, as = token()): Promise<T> {
  if (!as) throw new MetaError("setup", "META_ACCESS_TOKEN is not set");
  const url = `${BASE}/${path}?${new URLSearchParams(params)}`;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    let body: (T & { error?: GraphError }) | null;
    try {
      res = await fetch(url, {
        headers: { Authorization: `Bearer ${as}` },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      body = (await res.json().catch(() => null)) as (T & { error?: GraphError }) | null;
    } catch (err) {
      if (attempt < 1) continue;
      throw new MetaError("failed", err instanceof Error ? err.message : "network error");
    }
    if (res.ok && body && !body.error) return body;
    const e = body?.error ?? {};
    const reason = reasonOf(e);
    if (reason === "failed" && attempt < 2 && (e.is_transient || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      continue;
    }
    throw new MetaError(reason, `${e.code ?? res.status}: ${e.message ?? "no answer"}`);
  }
}

type Page<T> = { data?: T[]; paging?: { cursors?: { after?: string }; next?: string } };

async function all<T>(path: string, params: Record<string, string>, pages = Infinity): Promise<T[]> {
  const out: T[] = [];
  let after = "";
  for (let n = 1; ; n++) {
    const page = await graph<Page<T>>(path, after ? { ...params, after } : params);
    out.push(...(page.data ?? []));
    // `next` itself carries the token in its address, so only the cursor is used.
    const cursor = page.paging?.next ? page.paging.cursors?.after : undefined;
    if (!cursor || cursor === after || n >= pages) return out;
    after = cursor;
  }
}

/* ---------------------------------------------------------- accounts ---- */

export type MetaAccount = { metaId: string; name: string; currency: string; timezone: string };

/** Every ad account the token may read. */
export async function listMetaAccounts(): Promise<MetaAccount[]> {
  const rows = await all<{ account_id: string; name?: string; currency?: string; timezone_name?: string }>(
    "me/adaccounts",
    { fields: "account_id,name,currency,timezone_name", limit: "200" },
  );
  return rows
    .map((r) => ({
      metaId: r.account_id,
      name: r.name ?? r.account_id,
      currency: r.currency ?? "",
      timezone: r.timezone_name ?? "Africa/Cairo",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/* ------------------------------------------------------------- money ---- */

/**
 * The balance out of Meta's own words for a prepaid account's funding,
 * "Available balance (E£12,345.67 EGP)": the API has no plain number for it.
 * Null when it says anything else, so a wrong figure is never shown.
 */
export function readBalance(display: string | undefined): number | null {
  const m = /balance[^(]*\(([^)]*)\)/i.exec(display ?? "");
  // The minus of an overdrawn account comes before the currency: "(-E£120.50 EGP)".
  const n = m ? /(-?)[^\d-]*(\d[\d,]*(?:\.\d+)?)/.exec(m[1]) : null;
  const value = n ? Number(n[1] + n[2].replace(/,/g, "")) : NaN;
  return Number.isFinite(value) ? value : null;
}

/** `funding_source_details.type` of money paid in ahead; a card is 1. */
const STORED = 20;

/** The API gives plain amounts in hundredths, as piastres. */
const HUNDREDTHS = 100;

/**
 * The money paid in ahead that an ad account still has. Meta tells only of the
 * account's main payment method, so once that is a card the balance is null:
 * no other field has it. `due` is what the ads spent and Meta has not taken yet.
 */
export async function accountMoney(metaId: string): Promise<{ balance: number | null; due: number; timezone: string }> {
  const a = await graph<{ funding_source_details?: { type?: number; display_string?: string }; balance?: string; timezone_name?: string }>(
    `act_${metaId}`,
    { fields: "funding_source_details,balance,timezone_name", locale: "en_US" },
  );
  const main = a.funding_source_details;
  // Meta leaves the funding out for a token that may only read results.
  if (!main) throw new MetaError("permission", "no funding_source_details");
  const balance = readBalance(main.display_string);
  if (balance === null && main.type === STORED) throw new MetaError("failed", "a balance in words that are not known");
  return { balance, due: num(a.balance) / HUNDREDTHS, timezone: a.timezone_name ?? "Africa/Cairo" };
}

/** Money put in the balance, or taken by Meta for the ads when it is under zero. */
export type Movement = { at: string; amount: number };
type Activity = { event_type?: string; event_time?: string; extra_data?: string };

/** One line of the account's activity log as money; null when it is not about money that moved. */
export function readMovement(a: Activity): Movement | null {
  const [field, sign] = a.event_type === "funding_event_successful" ? ["amount", 1] : a.event_type === "ad_account_billing_charge" ? ["new_value", -1] : ["", 0];
  if (!field) return null;
  let value: unknown;
  try {
    value = (JSON.parse(a.extra_data ?? "") as Record<string, unknown>)[field];
  } catch {
    // Told below: a movement left out would make the balance wrong.
  }
  const amount = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof amount !== "number" || !Number.isFinite(amount) || !a.event_time || Number.isNaN(Date.parse(a.event_time)))
    throw new MetaError("failed", `a ${a.event_type} in words that are not known`);
  return { at: new Date(a.event_time).toISOString(), amount: (sign * amount) / HUNDREDTHS };
}

/** Every top-up that reached the account and every charge for its ads after this moment, the oldest first. */
export async function movementsSince(metaId: string, since: string): Promise<Movement[]> {
  const from = Date.parse(since);
  const params: Record<string, string> = {
    category: "BUDGET",
    fields: "event_type,event_time,extra_data",
    since: String(Math.floor(from / 1000)),
    until: String(Math.ceil(Date.now() / 1000)),
    limit: "200",
  };
  const rows: Activity[] = [];
  for (let after = ""; ; ) {
    const page = await graph<Page<Activity>>(`act_${metaId}/activities`, after ? { ...params, after } : params);
    rows.push(...(page.data ?? []));
    if (!page.paging?.next) break;
    const cursor = page.paging.cursors?.after;
    // Half a log is a wrong balance.
    if (!cursor || cursor === after) throw new MetaError("failed", "the activity log stopped before its end");
    after = cursor;
  }
  return rows
    .map(readMovement)
    .filter((m): m is Movement => m !== null && Date.parse(m.at) > from)
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** What the whole account spent on each day it spent anything. */
export async function dailySpend(metaId: string, from: string, to: string): Promise<Map<string, number>> {
  const rows = await all<{ date_start: string; spend?: string }>(`act_${metaId}/insights`, {
    level: "account",
    time_increment: "1",
    time_range: JSON.stringify({ since: from, until: to }),
    fields: "spend",
    limit: "100",
  });
  return new Map(rows.map((r) => [r.date_start, num(r.spend)]));
}

/* ---------------------------------------------------------- insights ---- */

type Action = { action_type?: string; value?: string };
type InsightRow = {
  ad_id: string;
  ad_name?: string;
  adset_name?: string;
  campaign_name?: string;
  objective?: string;
  date_start: string;
  spend?: string;
  impressions?: string;
  inline_link_clicks?: string;
  actions?: Action[];
  action_values?: Action[];
} & Partial<Record<VideoField, Action[]>>;

const VIDEO = {
  video_play_actions: "plays",
  video_thruplay_watched_actions: "thruplay",
  video_p25_watched_actions: "p25",
  video_p50_watched_actions: "p50",
  video_p75_watched_actions: "p75",
  video_p95_watched_actions: "p95",
  video_p100_watched_actions: "p100",
} as const;
type VideoField = keyof typeof VIDEO;

const INSIGHT_FIELDS = [
  "ad_id",
  "ad_name",
  "adset_name",
  "campaign_name",
  "objective",
  "spend",
  "impressions",
  "inline_link_clicks",
  "actions",
  "action_values",
  ...Object.keys(VIDEO),
].join(",");

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * The first of these action types that is there. The omni_ ones cover
 * website, app and shop together, each counted once; the plain ones are for
 * accounts that do not report them. They overlap, so they are never added up.
 */
const action = (list: Action[] | undefined, ...types: string[]) => {
  for (const t of types) {
    const hit = list?.find((a) => a.action_type === t);
    if (hit) return num(hit.value);
  }
  return 0;
};

export type InsightDay = {
  adId: string;
  day: string;
  name: string;
  adset: string;
  campaign: string;
  objective: string;
  totals: Totals;
};

export function readInsight(r: InsightRow): InsightDay {
  const t = zero();
  t.spend = num(r.spend);
  t.impressions = num(r.impressions);
  t.clicks = num(r.inline_link_clicks);
  t.purchases = action(r.actions, "omni_purchase", "purchase");
  t.value = action(r.action_values, "omni_purchase", "purchase");
  t.atc = action(r.actions, "omni_add_to_cart", "add_to_cart");
  t.checkout = action(r.actions, "omni_initiated_checkout", "initiate_checkout");
  t.lpv = action(r.actions, "omni_landing_page_view", "landing_page_view");
  t.v3s = action(r.actions, "video_view");
  for (const [field, key] of Object.entries(VIDEO) as [VideoField, (typeof VIDEO)[VideoField]][]) {
    t[key] = num(r[field]?.[0]?.value);
  }
  return {
    adId: r.ad_id,
    day: r.date_start,
    name: r.ad_name ?? "",
    adset: r.adset_name ?? "",
    campaign: r.campaign_name ?? "",
    objective: r.objective ?? "",
    totals: t,
  };
}

/** One row per ad per day it was shown, with each ad set's own attribution, as in Ads Manager. */
export async function fetchInsights(metaId: string, from: string, to: string): Promise<InsightDay[]> {
  const rows = await all<InsightRow>(`act_${metaId}/insights`, {
    level: "ad",
    time_increment: "1",
    time_range: JSON.stringify({ since: from, until: to }),
    fields: INSIGHT_FIELDS,
    use_unified_attribution_setting: "true",
    limit: "300",
  });
  return rows.map(readInsight).filter((r) => NUMBERS.some((k) => r.totals[k] > 0));
}

/* --------------------------------------------------------------- ads ---- */

type Linked = { link?: string; call_to_action?: { value?: { link?: string } } };
type RawCreative = {
  title?: string;
  body?: string;
  object_type?: string;
  image_hash?: string;
  image_url?: string;
  thumbnail_url?: string;
  video_id?: string;
  product_set_id?: string;
  effective_object_story_id?: string;
  object_story_spec?: { link_data?: Linked; video_data?: Linked; template_data?: Linked };
  asset_feed_spec?: {
    videos?: { video_id?: string }[];
    images?: { hash?: string }[];
    titles?: { text?: string }[];
    bodies?: { text?: string }[];
    link_urls?: { website_url?: string }[];
  };
};
export type RawAd = {
  id: string;
  name?: string;
  effective_status?: string;
  created_time?: string;
  preview_shareable_link?: string;
  creative?: RawCreative;
};

export type AdDetails = {
  adId: string;
  status: string;
  launched: string | null;
  creativeKey: string;
  format: Format;
  videoId: string | null;
  headline: string;
  body: string;
  landing: string;
  previewUrl: string | null;
  /** Where Meta has the cover now; the link stops working after a few days. */
  cover: string | null;
};

const https = (v?: string) => (v?.startsWith("https://") ? v : null);

/** The page an ad opens, as "shop.com/products/x": without the tracking that makes one page look like many. */
function landingOf(c: RawCreative): string {
  const s = c.object_story_spec;
  const linked = [s?.link_data, s?.video_data, s?.template_data].map((d) => d?.link ?? d?.call_to_action?.value?.link);
  const url = [...linked, c.asset_feed_spec?.link_urls?.find((l) => l.website_url)?.website_url].find(Boolean);
  if (!url || !URL.canParse(url)) return "";
  const { protocol, host, pathname } = new URL(url);
  if (!/^https?:$/.test(protocol)) return "";
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // A name with a stray % in it stays as it is.
  }
  return `${host.replace(/^www\./, "")}${path}`.replace(/\/+$/, "").slice(0, 500);
}

/** What an ad shows, so every ad with the same video or image counts as one creative. */
export function readAd(ad: RawAd): AdDetails {
  const c = ad.creative ?? {};
  const feed = c.asset_feed_spec;
  const video = c.video_id ?? feed?.videos?.find((v) => v.video_id)?.video_id ?? null;
  const image = c.image_hash ?? feed?.images?.find((i) => i.hash)?.hash ?? null;
  const format: Format = c.product_set_id ? "catalog" : video || c.object_type === "VIDEO" ? "video" : "image";
  const key = c.product_set_id
    ? `catalog:${c.product_set_id}`
    : video
      ? `video:${video}`
      : image
        ? `image:${image}`
        : c.effective_object_story_id
          ? `post:${c.effective_object_story_id}`
          : `ad:${ad.id}`;
  return {
    adId: ad.id,
    status: ad.effective_status ?? "",
    launched: ad.created_time?.slice(0, 10) ?? null,
    creativeKey: key,
    format,
    videoId: video,
    headline: (c.title ?? feed?.titles?.[0]?.text ?? "").slice(0, 500),
    body: (c.body ?? feed?.bodies?.[0]?.text ?? "").slice(0, 4000),
    landing: landingOf(c),
    previewUrl: https(ad.preview_shareable_link),
    // An image ad's own file is sharper than the thumbnail made of it.
    cover: (format === "image" ? https(c.image_url) : null) ?? https(c.thumbnail_url),
  };
}

const AD_FIELDS =
  "id,name,effective_status,created_time,preview_shareable_link," +
  "creative.thumbnail_width(640).thumbnail_height(640)" +
  "{title,body,object_type,image_hash,image_url,thumbnail_url,video_id,product_set_id,effective_object_story_id,object_story_spec,asset_feed_spec}";

const ANY_STATUS = [
  "ACTIVE",
  "PAUSED",
  "DELETED",
  "PENDING_REVIEW",
  "DISAPPROVED",
  "PREAPPROVED",
  "PENDING_BILLING_INFO",
  "CAMPAIGN_PAUSED",
  "ARCHIVED",
  "ADSET_PAUSED",
  "IN_PROCESS",
  "WITH_ISSUES",
];

/** The details of up to 50 ads. An ad Meta no longer hands out is just not in the answer. */
export async function fetchAds(metaId: string, ids: string[]): Promise<AdDetails[]> {
  if (!ids.length) return [];
  const rows = await all<RawAd>(`act_${metaId}/ads`, {
    fields: AD_FIELDS,
    filtering: JSON.stringify([
      { field: "ad.id", operator: "IN", value: ids },
      { field: "ad.effective_status", operator: "IN", value: ANY_STATUS },
    ]),
    limit: "50",
  });
  return rows.map(readAd);
}

/* ------------------------------------------------------------- media ---- */

/**
 * A video posted on a Facebook Page may be handed out to that Page's own token
 * only. Ours can ask for one when the system user has the Page and the token
 * has `pages_show_list` and `pages_read_engagement`.
 */
async function sourceFromPage(videoId: string): Promise<string | null> {
  try {
    const { from } = await graph<{ from?: { id?: string } }>(videoId, { fields: "from{id}" });
    if (!from?.id) return null;
    const page = await graph<{ access_token?: string }>(from.id, { fields: "access_token" });
    if (!page.access_token) return null;
    return https((await graph<{ source?: string }>(videoId, { fields: "source" }, page.access_token)).source);
  } catch (err) {
    console.error("[creative] page video:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Where a video can be played from right now, or null when the token may not see it. */
export async function videoSource(videoId: string): Promise<{ url: string | null }> {
  const v = await graph<{ source?: string }>(videoId, { fields: "source" });
  return { url: https(v.source) ?? (await sourceFromPage(videoId)) };
}

type RawVideo = { id: string; length?: number };
const seconds = (v: Pick<RawVideo, "length">) => (typeof v.length === "number" && v.length > 0 ? v.length : null);

/** The lengths of the videos in an ad account's library, in seconds. Counts against the account's own limit, not the app's. */
export async function libraryLengths(metaId: string): Promise<Map<string, number>> {
  const rows = await all<RawVideo>(`act_${metaId}/advideos`, { fields: "id,length", limit: "100" }, 10);
  return new Map(rows.flatMap((v) => (seconds(v) ? [[v.id, seconds(v)!] as const] : [])));
}

/** One video's length in seconds. */
export async function videoLength(videoId: string): Promise<number | null> {
  return seconds(await graph<RawVideo>(videoId, { fields: "length" }));
}

const META_HOST = /(^|\.)(fbcdn\.net|facebook\.com|cdninstagram\.com|fbsbx\.com)$/;
const IMAGE_TYPE = /^image\/(jpeg|png|webp|gif)\b/;
const MAX_COVER = 5 * 1024 * 1024;

/** A cover's bytes, from Meta's own hosts only. */
export async function fetchCover(url: string): Promise<{ bytes: Uint8Array; type: string } | null> {
  const from = new URL(url);
  if (from.protocol !== "https:" || !META_HOST.test(from.hostname)) return null;
  const res = await fetch(from, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000) });
  const type = IMAGE_TYPE.exec(res.headers.get("content-type") ?? "")?.[0];
  if (!res.ok || !type) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  return bytes.length && bytes.length <= MAX_COVER ? { bytes, type } : null;
}
