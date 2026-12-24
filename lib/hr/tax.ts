import type { Rules } from "./rules";

/**
 * Egyptian salary tax and social insurance, the employee's side. Used only
 * when the director turns the automatic calculation on; the accountant can
 * still change every line.
 *
 * Tax: Income Tax Law 91/2005 as amended by Law 7/2024. EGP 20,000 a year is
 * exempt for employees, then the brackets below; past 600,000 a year the
 * lowest ones stop applying, one after the other.
 */

const BRACKETS: [upTo: number, rate: number][] = [
  [40_000, 0],
  [55_000, 0.1],
  [70_000, 0.15],
  [200_000, 0.2],
  [400_000, 0.225],
  [1_200_000, 0.25],
  [Infinity, 0.275],
];
/** Above this much a year, the first bracket that still applies. */
const DROPPED: [above: number, first: number][] = [
  [1_200_000, 5],
  [900_000, 4],
  [800_000, 3],
  [700_000, 2],
  [600_000, 1],
];
const PERSONAL_EXEMPTION = 20_000;

/** A year's tax on a net taxable income, the personal exemption already taken off. */
export function annualTax(net: number) {
  const income = Math.max(0, net);
  const first = DROPPED.find(([above]) => income > above)?.[1] ?? 0;
  let tax = 0;
  let from = 0;
  BRACKETS.forEach(([upTo, rate], i) => {
    if (i < first) return; // Its income is taxed at the first rate that applies.
    if (income > from) tax += (Math.min(income, upTo) - from) * rate;
    from = upTo;
  });
  return tax;
}

/** A month's tax: twelve like it, a year's tax, a twelfth. */
export const monthlyTax = (taxable: number) =>
  Math.round((annualTax(Math.max(0, taxable) * 12 - PERSONAL_EXEMPTION) / 12) * 100) / 100;

/**
 * The employee's share and the wage it is paid on, by year. 2026: 11% on
 * 2,700 to 16,700. From January 2027 the limits are 3,200 to 19,300 and the
 * pension branch adds half a point on the employee (NOSI, 22 Dec 2026).
 */
export const INSURANCE: { from: string; rate: number; min: number; max: number }[] = [
  { from: "2027-01", rate: 11.5, min: 3200, max: 19300 },
  { from: "0000-00", rate: 11, min: 2700, max: 16700 },
];

export function insuranceOf(month: string, wage: number | null, set: Rules["insurance"]) {
  if (wage === null) return 0;
  const law = INSURANCE.find((i) => i.from <= month)!;
  const base = Math.min(Math.max(wage, set.min ?? law.min), set.max ?? law.max);
  return Math.round(base * (set.rate ?? law.rate)) / 100;
}
