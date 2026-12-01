// Values several steps share, always traced to a fact.

import type { Ctx } from "../../../lib/engine/types.ts";
import { fact } from "../facts.ts";

export type Price = { value: number; label: string; factIds: string[] };

/** The car's price: the model picked in step 3 (or the price the user entered), else the US average. */
export function carPrice(ctx: Ctx, modelPrice?: (ctx: Ctx) => Price | undefined): Price {
  const picked = modelPrice?.(ctx);
  if (picked) return picked;
  return {
    value: fact("kbb-atp-oct-2026"),
    label: "the average price paid for a new car",
    factIds: ["kbb-atp-oct-2026"],
  };
}

/** Years the user expects to keep the car (step 1 question). */
export function yearsKept(ctx: Ctx): number {
  const a = ctx.answer("keep-years");
  return a === "short" ? 3 : a === "long" ? 7 : 5;
}

/** Miles a year for each answer to the "miles" question (asked in step 3). "typical" uses KBB's per-driver average. */
export function milesFor(ctx: Ctx): number {
  const a = ctx.answer("miles");
  if (a === "low") return 8000;
  if (a === "high") return fact("aaa-miles-per-year-assumed"); // AAA's 15,000
  return fact("kbb-miles-per-driver");
}
