// The plan's cost block: plain arithmetic over the person's own answers and sourced averages.
// Uses the same inputs as steps 3 and 4 (ownership() and the loan terms) and math.ts.

import type { Ctx } from "../../lib/engine/types.ts";
import { loanPayment, totalInterest } from "../../lib/engine/math.ts";
import { fact } from "./facts.ts";
import { LOAN_MONTHS, numbers as payNumbers } from "./steps/pay.ts";
import { yearsKept } from "./steps/shared.ts";
import { ownership } from "./steps/which.ts";

export const TCO_YEARS = 5;

export type PlanCost = {
  car: string;
  price: { value: number; note: string; factIds: string[] };
  awd?: { word: string; cost?: number };
  payment:
    | { kind: "cash" }
    | {
        kind: "loan";
        down: number;
        downLabel: string;
        amount: number;
        apr: number;
        aprLabel: string;
        months: number;
        monthly: number;
        totalInterest: number;
      }
    | { kind: "lease"; monthly: number; years: number; total: number };
  reserve: number;
  fiveYear: { fuel: number; upkeep?: number; awd: number; total: number; miles: number };
  factIds: string[];
};

export function planCost(ctx: Ctx): PlanCost | null {
  const id = ctx.choice("which");
  const own = id ? ownership(id, ctx) : undefined;
  if (!own) return null;
  const pay = ctx.choice("pay") ?? "loan";
  const n = payNumbers(ctx);

  let payment: PlanCost["payment"];
  if (pay === "cash") payment = { kind: "cash" };
  else if (pay === "lease") {
    const years = yearsKept(ctx);
    const monthly = fact("experian-lease-payment");
    payment = { kind: "lease", monthly, years, total: monthly * 12 * years };
  } else {
    const amount = Math.max(0, own.price - n.down);
    payment = {
      kind: "loan",
      down: n.down,
      downLabel: n.downAnswer === "average" ? "the average down payment, an assumption" : n.downAnswer === "none" ? "nothing down" : "20% down",
      amount,
      apr: n.apr,
      aprLabel: n.rateText.includes("average") ? `the ${own.used ? "used" : "new"}-car average rate` : "the average rate for your credit",
      months: LOAN_MONTHS,
      monthly: loanPayment(amount, n.apr, LOAN_MONTHS),
      totalInterest: totalInterest(amount, n.apr, LOAN_MONTHS),
    };
  }

  const awdCost = own.awd?.cost ?? 0;
  const fuel = TCO_YEARS * own.fuelPerYear;
  const upkeep = own.upkeepPerYear !== undefined ? TCO_YEARS * own.upkeepPerYear : undefined;
  return {
    car: own.name,
    price: { value: own.basePrice, note: own.priceNote, factIds: own.priceFactIds },
    awd: own.awd,
    payment,
    reserve: own.reserve,
    fiveYear: { fuel, upkeep, awd: awdCost, total: fuel + (upkeep ?? 0) + awdCost, miles: own.miles },
    factIds: [...own.priceFactIds, ...own.fuelFactIds, ...own.upkeepFactIds, ...(payment.kind === "loan" ? [n.aprId] : [])],
  };
}
