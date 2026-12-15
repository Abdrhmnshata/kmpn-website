import "server-only";
import type { Device, DeviceType } from "@/lib/portal/device";
import { adminClient } from "./admin";

/**
 * The client portal's activity log: `portal_visits`, made by
 * supabase/migrations/0002_portal_visits.sql. Only the service-role key can
 * read or write it, so this stays on the server.
 */

type Place = { country: string | null; city: string | null };

/** Adds a page to the client's visit in progress, or starts a new visit. */
export async function logVisit(v: { userId: string; page: string } & Device & Place): Promise<void> {
  const supabase = adminClient();
  if (!supabase) return;
  const { error } = await supabase.rpc("log_portal_visit", {
    p_user: v.userId,
    p_page: v.page,
    p_device_type: v.type,
    p_device: v.device,
    p_os: v.os,
    p_browser: v.browser,
    p_country: v.country,
    p_city: v.city,
  });
  if (error) console.error("[visits] not logged:", error.code, error.message);
}

type SeenOn = Place & {
  device_type: DeviceType | null;
  device: string | null;
  os: string | null;
  browser: string | null;
};

/** One account: first and last time, and where the latest visit came from. */
export type VisitSummary = SeenOn & { user_id: string; first_at: string; last_at: string; visits: number };

export type Visit = SeenOn & {
  id: number;
  /** "login": a sign-in from before the log, so no device, place or pages. */
  source: "visit" | "login";
  started_at: string;
  last_seen_at: string;
  /** Menu keys (lib/portal/nav.ts), in the order they were opened. */
  pages: string[];
};

/** PostgREST and Postgres for "no such table": the migration has not been run. */
const MISSING = new Set(["PGRST205", "42P01"]);

/** Every account that ever opened the portal; null when the log is not set up yet. */
export async function listVisitSummaries(): Promise<VisitSummary[] | null> {
  const supabase = adminClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("portal_visit_summary").select("*");
  if (error) {
    if (MISSING.has(error.code)) return null;
    throw new Error(error.message);
  }
  return data as VisitSummary[];
}

export const VISITS_SHOWN = 100;

/** One account's latest visits, newest first. */
export async function listVisits(userId: string): Promise<Visit[]> {
  const supabase = adminClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("portal_visits")
    .select("id, source, started_at, last_seen_at, pages, device_type, device, os, browser, country, city")
    .eq("user_id", userId)
    .order("last_seen_at", { ascending: false })
    .limit(VISITS_SHOWN);
  if (error) {
    if (MISSING.has(error.code)) return [];
    throw new Error(error.message);
  }
  return data as Visit[];
}
