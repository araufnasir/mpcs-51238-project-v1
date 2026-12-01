// Plain-code money math. Every number a verdict shows comes from here or from a sourced fact.

/** Monthly payment on an amortized loan. apr is a percent, e.g. 6.35. */
export function loanPayment(principal: number, aprPercent: number, months: number): number {
  if (principal <= 0) return 0;
  const r = aprPercent / 100 / 12;
  if (r === 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

/** Total interest paid over the life of the loan. */
export function totalInterest(principal: number, aprPercent: number, months: number): number {
  return loanPayment(principal, aprPercent, months) * months - Math.max(principal, 0);
}

/**
 * Turns amounts into 1-5 ratings by ratio to the best value, so "twice the cost" rates about
 * half as well. lowerIsBetter for costs. One decimal; never below 1.
 */
export function amountsToRatings(values: Record<string, number>, lowerIsBetter = true): Record<string, number> {
  const nums = Object.values(values);
  const best = lowerIsBetter ? Math.min(...nums) : Math.max(...nums);
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(values)) {
    let ratio: number;
    if (lowerIsBetter) ratio = v <= 0 ? 1 : best <= 0 ? 0 : best / v;
    else ratio = best <= 0 ? 1 : v / best;
    out[id] = Math.max(1, Math.round(5 * ratio * 10) / 10);
  }
  return out;
}

export const usd = (n: number) =>
  `$${Math.round(n).toLocaleString("en-US")}`;

/** Interest paid in the first `upTo` months of an amortized loan. */
export function interestPaid(principal: number, aprPercent: number, months: number, upTo: number): number {
  const pay = loanPayment(principal, aprPercent, months);
  const r = aprPercent / 100 / 12;
  let balance = principal;
  let interest = 0;
  for (let m = 0; m < Math.min(upTo, months); m++) {
    const i = balance * r;
    interest += i;
    balance -= pay - i;
  }
  return interest;
}

/**
 * Like amountsToRatings, but on a fixed spread: the best gets 5 and anything `span` (25%) worse or more
 * gets 1, linearly in between. Used where options are close (e.g. cars in one budget), so a real 10% gap
 * shows as a real difference instead of 4.5 vs 5.
 */
export function spreadRatings(values: Record<string, number>, lowerIsBetter = true, span = 0.25): Record<string, number> {
  const nums = Object.values(values);
  const best = lowerIsBetter ? Math.min(...nums) : Math.max(...nums);
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(values)) {
    const worse = best === 0 ? 0 : lowerIsBetter ? (v - best) / best : (best - v) / best;
    out[id] = Math.round((5 - 4 * Math.min(1, Math.max(0, worse / span))) * 10) / 10;
  }
  return out;
}
