import "server-only";
import { COMMERCE, STUDIO } from "@/lib/portfolio";
import type { Cover, ShopifyStore, StudioCase } from "./types";

/**
 * The site already holds the covers of most of the portfolio (public/portfolio),
 * so the partner portal shows those and falls back on the Notion page's cover.
 */

const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9؀-ۿ]/g, "");
const COVERS = new Map<string, Cover>();
for (const p of STUDIO) if (p.cover) COVERS.set(p.id, p.cover);
for (const s of COMMERCE) {
  if (!s.image) continue;
  COVERS.set(s.id, s.image);
  // By name too: a store copied to another database has another id.
  COVERS.set(`store:${key(s.name)}`, s.image);
}

export const siteCover = (item: StudioCase | ShopifyStore): Cover | null =>
  COVERS.get(item.id) ?? ("store" in item ? (COVERS.get(`store:${key(item.name)}`) ?? null) : null);

/** The site's own list, for when the Notion databases cannot be read. */
export const siteStudio = (): StudioCase[] =>
  STUDIO.map((p) => ({
    id: p.id,
    name: p.name,
    types: p.services,
    market: p.country,
    year: p.year,
    status: null,
    brandBook: p.brandBook,
    caseStudy: p.behance,
    cover: p.cover,
  }));

export const siteStores = (): ShopifyStore[] =>
  COMMERCE.map((s) => ({
    id: s.id,
    name: s.name,
    store: s.url,
    status: s.status === "active" ? "Active & Running" : null,
    projectStatus: null,
    year: s.year,
    cover: s.image,
  }));
