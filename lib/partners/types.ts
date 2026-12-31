import { formatMoney } from "@/lib/portal/format";
import type { Terms } from "./buyers";

/** The partner portal's data, as its pages read it. Money always carries its own currency. */

export const SECTIONS = ["overview", "clients", "referrals", "portfolio", "meetings"] as const;
export type Section = (typeof SECTIONS)[number];

/** A company KMPN works with both ways, or a media buyer, who only refers clients (./buyers.ts). */
export type Kind = "partner" | "buyer";

export const STAGES = [
  "Awaiting Feedback",
  "Under Review",
  "Client Contacted",
  "Meeting Scheduled",
  "Closed Won",
  "Not a Fit",
] as const;
export type Stage = (typeof STAGES)[number];

export const FITS = ["Yes", "Maybe", "No"] as const;
export type Fit = (typeof FITS)[number];

/** `fit` is null when only text was written, straight in Notion. */
export type Feedback = { fit: Fit | null; text: string; services: string; times: string; at: string };

export type Client = {
  id: string;
  name: string;
  companyStatus: string | null;
  priority: string | null;
  country: string | null;
  store: string | null;
  year: string | null;
  since: string | null;
  projectStatus: string | null;
};

export type ClientRow = Client & { stage: Stage; feedback: Feedback | null };

/** Who sent the client. The side that received it pays the commission. */
export type Direction = "kmpn" | "partner";

export const PAYMENTS = ["Not due yet", "Due", "Paid"] as const;
export type Payment = (typeof PAYMENTS)[number];

export const CURRENCIES = ["EGP", "SAR", "USD", "AED"] as const;

export type Deal = {
  id: string;
  client: string;
  store: string | null;
  from: Direction;
  service: string;
  stage: Stage;
  /** Null until the deal is agreed. */
  value: number | null;
  currency: string;
  /** Percent of the deal's value. */
  rate: number | null;
  payment: Payment;
  /** It has a deal in Pipedrive, which sets `stage`. */
  linked?: boolean;
  /** For a media buyer's commission. */
  terms?: Terms;
};

/** A Notion or site image; sizes are known only for the site's own. */
export type Cover = { src: string; width?: number; height?: number };

export type StudioCase = {
  id: string;
  name: string;
  types: string[];
  market: string | null;
  year: string | null;
  status: string | null;
  brandBook: string | null;
  caseStudy: string | null;
  cover?: Cover | null;
};

export type ShopifyStore = {
  id: string;
  name: string;
  store: string | null;
  status: string | null;
  projectStatus: string | null;
  year: string | null;
  cover?: Cover | null;
};

export type Meeting = { id: string; name: string; date: string | null; status: string | null; recording: string | null };

export type Partner = {
  slug: string;
  name: string;
  kind: Kind;
  sections: Section[];
  clients: ClientRow[];
  deals: Deal[];
  studio: StudioCase[];
  shopify: ShopifyStore[];
  meetings: Meeting[];
  /** Sections whose source could not be read this time. */
  unread?: Section[];
};

export const commission = (d: Deal) => (d.value === null || d.rate === null ? null : (d.value * d.rate) / 100);

/** Commissions with this payment state, one figure per currency (currencies are never added together). */
export function totals(deals: Deal[], payment: Payment): string {
  const sums = new Map<string, number>();
  for (const d of deals) {
    const c = commission(d);
    if (c !== null && d.payment === payment) sums.set(d.currency, (sums.get(d.currency) ?? 0) + c);
  }
  return sums.size ? [...sums].map(([cur, n]) => formatMoney(n, cur)).join(" + ") : "0";
}
