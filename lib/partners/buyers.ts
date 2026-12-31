import type { Deal, Payment } from "./types";

/**
 * Media buyers: partners who run a store's ads and refer the store to KMPN
 * Commerce. No server code: the forms and tables in the browser use this too.
 * The percent of each package is private, this repository is not: ./rates.ts.
 */

/** KMPN Commerce's packages, as written in Notion's "Package". */
export const PACKAGES = ["الانطلاقة", "التحوّل", "التطوير", "الانتقال"] as const;
export type Package = (typeof PACKAGES)[number];

/** The percent of each package; one that is not set is null. */
export type Rates = Record<Package, number | null>;

/** What a media buyer's commission is counted from. */
export type Terms = {
  /** What the media buyer expected, until the deal is agreed. */
  package: Package | null;
  /** The day the store opened, YYYY-MM-DD. */
  launch: string | null;
  /** The client pays in installments. */
  installments: boolean;
  /** The day the last installment was paid. */
  lastPaid: string | null;
};

export const NO_TERMS: Terms = { package: null, launch: null, installments: false, lastPaid: null };

/** A client who paid in full: this long after the store opens. */
export const DUE_DAYS = 30;

/** The day the commission falls due; null while it is not known. In installments, the day the last one was paid. */
export function dueDate(terms: Terms): string | null {
  if (terms.installments) return terms.lastPaid;
  if (!terms.launch) return null;
  const day = new Date(`${terms.launch}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + DUE_DAYS);
  return day.toISOString().slice(0, 10);
}

/** Today in Cairo, YYYY-MM-DD. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());

/** Only the director says a commission is paid; that it is due follows from the date. */
function paymentOf(deal: Deal, on: string): Payment {
  if (deal.payment !== "Not due yet") return deal.payment;
  const due = deal.terms ? dueDate(deal.terms) : null;
  return deal.stage === "Closed Won" && deal.value !== null && deal.rate !== null && due !== null && due <= on ? "Due" : "Not due yet";
}

/** The deal with its package's rate, unless the director wrote another, and what is due by `on`. */
export function buyerDeal(deal: Deal, rates: Rates, on: string): Deal {
  const name = deal.terms?.package;
  const rated = { ...deal, rate: deal.rate ?? (name ? rates[name] : null) };
  return { ...rated, payment: paymentOf(rated, on) };
}
