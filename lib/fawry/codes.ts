/** A Fawry code, and how lists of them are read. Shared by the server and the pages. */

export const CODE_STATES = ["Pending", "Paid", "Expired"] as const;
export type CodeState = (typeof CODE_STATES)[number];
export const PLATFORMS = ["Meta", "TikTok", "Snapchat", "Google"] as const;

export type Code = {
  id: number;
  code: string;
  amount: number;
  /** The day it is to be paid by. */
  day: string;
  platform: string;
  status: CodeState;
  /** Who marked it paid, and when; empty for codes that came from the old sheet. */
  paidName: string;
  paidAt: string | null;
  /** When it was put in the portal. */
  added: string;
};

export type NewCode = { code: string; amount: number; day: string; platform: string };

/** What came of a change: "changed" is a code someone else changed first, "gone" one that was deleted. */
export type WriteResult = "ok" | "changed" | "gone" | "failed";
/** What came of setting the safe balance, or the balance to count from. */
export type SafeResult = "ok" | "amount" | "failed";
export type AddResult = "ok" | "taken" | "code" | "amount" | "day" | "failed";

/** How long a client can take back a code they marked paid. */
export const UNDO_MINUTES = 15;

/** Arabic digits and spaces, as a pasted number may have them, made plain. */
export const plain = (text: string) =>
  text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\s\u200e\u200f\u202a-\u202e\u2066-\u2069-]/g, "");

export const isCode = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9]{4,30}$/.test(v);

/** Codes to pay, the most urgent first. */
export const waitingOf = (codes: Code[]) => codes.filter((c) => c.status === "Pending").sort((a, b) => a.day.localeCompare(b.day) || a.id - b.id);

export const monthsOf = (codes: Code[], today: string) => [...new Set([today.slice(0, 7), ...codes.map((c) => c.day.slice(0, 7))])].sort().reverse();

export const inMonth = (codes: Code[], month: string) => codes.filter((c) => c.day.startsWith(month)).sort((a, b) => b.day.localeCompare(a.day) || b.id - a.id);

/** Money by day (YYYY-MM-DD). */
export type ByDay = Map<string, number>;

/**
 * The balance now, from one someone read on Meta and what moved since, the
 * oldest first: top-ups over zero, charges under it. It never goes under zero:
 * past it the card pays, and that is not taken out of the next top-up.
 */
export const countBalance = (from: number, moved: { amount: number }[]) => moved.reduce((left, m) => Math.max(0, left + m.amount), from);
