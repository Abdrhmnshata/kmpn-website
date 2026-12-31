import "server-only";
import { PACKAGES, type Rates } from "./buyers";

/**
 * The media buyers' commission for each package, in percent. It lives in
 * MEDIA_BUYER_RATES, not here (this repository is public): four numbers
 * between commas, in the order of PACKAGES. A deal the director has saved
 * keeps the rate it was saved with. Without it the director types each rate.
 */
export function buyerRates(): Rates {
  const parts = (process.env.MEDIA_BUYER_RATES ?? "").split(",").map((p) => p.trim());
  return Object.fromEntries(
    PACKAGES.map((name, i) => {
      const rate = parts[i] ? Number(parts[i]) : NaN;
      return [name, rate >= 0 && rate <= 100 ? rate : null];
    }),
  ) as Rates;
}
