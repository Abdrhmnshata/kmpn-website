import "server-only";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { buyerDeal, today } from "./buyers";
import { siteCover } from "./portfolio";
import { buyerRates } from "./rates";
import type { Client, Deal, Feedback, Partner } from "./types";

/**
 * The partner portal's local preview: rows copied from Notion into
 * `.data/partners/<slug>.json` (git-ignored, real client data), and what is
 * typed in the preview's forms in `<slug>.saved.json`. Nothing is written to
 * Notion. The live portal (/partner) reads Notion itself: ./notion.ts.
 */

const DIR = path.join(process.cwd(), ".data", "partners");

type Saved = { feedback: Record<string, Feedback>; referred: Deal[] };
type Seed = Omit<Partner, "clients" | "kind"> & { kind?: Partner["kind"]; clients: Client[] };

export const isLocal = () => process.env.NODE_ENV !== "production";

/** The partners that have a file there. */
export async function localPartners(): Promise<string[]> {
  if (!isLocal()) return [];
  const files = await readdir(DIR).catch(() => [] as string[]);
  return files.flatMap((f) => f.match(/^([a-z0-9-]+)\.json$/)?.[1] ?? []);
}

async function readJson<T>(name: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path.join(DIR, name), "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

const readSaved = async (slug: string): Promise<Saved> =>
  (await readJson<Saved>(`${slug}.saved.json`)) ?? { feedback: {}, referred: [] };

export async function getPartner(slug: string): Promise<Partner | null> {
  if (!(await localPartners()).includes(slug)) return null;
  const [seed, saved] = await Promise.all([readJson<Seed>(`${slug}.json`), readSaved(slug)]);
  if (!seed) return null;
  const kind = seed.kind ?? "partner";
  const deals = [...seed.deals, ...saved.referred];
  return {
    ...seed,
    kind,
    clients: seed.clients.map((c) => {
      const feedback = saved.feedback[c.id] ?? null;
      return { ...c, feedback, stage: feedback ? "Under Review" : "Awaiting Feedback" };
    }),
    studio: seed.studio.map((s) => ({ ...s, cover: siteCover(s) })),
    shopify: seed.shopify.map((s) => ({ ...s, cover: siteCover(s) })),
    deals: kind === "buyer" ? deals.map((d) => buyerDeal(d, buyerRates(), today())) : deals,
  };
}

async function save(slug: string, change: (saved: Saved) => void) {
  if (!(await localPartners()).includes(slug)) throw new Error("The partner preview is local only");
  const saved = await readSaved(slug);
  change(saved);
  await writeFile(path.join(DIR, `${slug}.saved.json`), JSON.stringify(saved, null, 2));
}

export const saveFeedback = (slug: string, clientId: string, feedback: Feedback) =>
  save(slug, (s) => {
    s.feedback[clientId] = feedback;
  });

export const saveReferral = (slug: string, deal: Deal) =>
  save(slug, (s) => {
    s.referred.push(deal);
  });
