// Step 4: cash, loan or lease? Costs over the years you'd keep the car, computed in code.

import type { Ctx, StepModel, StepSpec } from "../../../lib/engine/types.ts";
import { amountsToRatings, interestPaid, loanPayment, usd } from "../../../lib/engine/math.ts";
import { research } from "../research/pay.ts";
import { fact } from "../facts.ts";
import { carPrice, yearsKept } from "./shared.ts";
import { choseUsed, chosenModelPrice } from "./which.ts";
import { milesFor } from "./whether.ts";

const LOAN_MONTHS = 60;

const APR_USED: Record<string, string> = {
  excellent: "experian-apr-used-super-prime",
  good: "experian-apr-used-prime",
  fair: "experian-apr-used-near-prime",
  low: "experian-apr-used-subprime",
  unsure: "experian-apr-used-overall",
};

const APR_NEW: Record<string, string> = {
  excellent: "experian-apr-new-super-prime",
  good: "experian-apr-new-prime",
  fair: "experian-apr-new-near-prime",
  low: "experian-apr-new-subprime",
  unsure: "experian-apr-new-overall",
};


function numbers(ctx: Ctx) {
  const price = carPrice(ctx, chosenModelPrice);
  const years = yearsKept(ctx);
  const months = years * 12;
  const used = choseUsed(ctx);
  const aprId = (used ? APR_USED : APR_NEW)[ctx.answer("credit")];
  const apr = fact(aprId);
  const down = Math.min(fact("edmunds-down-payment-new"), price.value);
  const principal = price.value - down;
  const payment = loanPayment(principal, apr, LOAN_MONTHS);
  const interest = interestPaid(principal, apr, LOAN_MONTHS, months);
  const depreciation = fact("aaa-depreciation-per-year") * years;
  const overMiles = Math.max(0, milesFor(ctx) - fact("fed-lease-mileage-low"));
  const leasePayment = fact("experian-lease-payment");
  const leaseTotal = (leasePayment * 12 + overMiles * fact("fed-lease-overage-high")) * years;
  return {
    price,
    years,
    apr,
    aprId,
    down,
    principal,
    payment,
    interest,
    depreciation,
    overMiles,
    leasePayment,
    cost: { cash: depreciation, loan: depreciation + interest, lease: leaseTotal },
  };
}

function optionsFor(ctx: Ctx) {
  const all = {
    cash: { id: "cash", name: "Pay cash" },
    loan: { id: "loan", name: "Take a loan" },
    lease: { id: "lease", name: "Lease it" },
  };
  const step1 = ctx.choice("whether");
  // You chose to lease in step 1: check it against financing a purchase. Chose to buy: cash or loan.
  if (step1 === "lease") return [all.lease, all.loan];
  if (step1 === "buy") return [all.cash, all.loan];
  return [all.cash, all.loan, all.lease];
}

function model(ctx: Ctx): StepModel {
  const n = numbers(ctx);
  const options = optionsFor(ctx);
  const ids = options.map((o) => o.id) as ("cash" | "loan" | "lease")[];
  const cost = amountsToRatings(Object.fromEntries(ids.map((id) => [id, n.cost[id]])));
  const savings = ctx.answer("savings");
  const short = n.years <= 3;
  const yearsText = `${n.years} years`;

  const depFacts = ["aaa-depreciation-per-year"];
  const loanFacts = [n.aprId, "edmunds-down-payment-new", ...depFacts, ...n.price.factIds];
  const leaseFacts = ["experian-lease-payment", ...(n.overMiles > 0 ? ["fed-lease-mileage-low", "fed-lease-overage-high"] : [])];

  const cells = {
    cash: {
      cost: {
        rating: cost.cash ?? 1,
        why: `Over ${yearsText} the car loses about ${usd(n.depreciation)} in value (AAA's average) and you pay no interest.`,
        factIds: depFacts,
      },
      cushion: {
        rating: savings === "yes" ? 3 : 1,
        why:
          savings === "yes"
            ? `You'd still have the 3 to 6 months of expenses experts suggest keeping saved.`
            : `Paying ${usd(n.price.value)} up front would eat into the 3 to 6 months of expenses experts suggest keeping.`,
        factIds: ["stlouisfed-emergency-fund-low", "stlouisfed-emergency-fund-high", ...n.price.factIds],
      },
      flex: { rating: 5, why: "The car is yours outright, so you can sell it whenever you like.", factIds: [] },
      own: { rating: 5, why: "You own it from day one, and whatever it's worth later is yours.", factIds: [] },
    },
    loan: {
      cost: {
        rating: cost.loan ?? 1,
        why: `At ${n.apr}% for your credit, a ${LOAN_MONTHS}-month loan costs about ${usd(n.payment)} a month and ${usd(n.interest)} in interest over ${yearsText}.`,
        factIds: loanFacts,
      },
      cushion: {
        rating: 4,
        why: `You only put down about ${usd(n.down)} (the average down payment), so most of your savings stay put.`,
        factIds: ["edmunds-down-payment-new"],
      },
      flex: {
        rating: 3,
        why: "You can sell any time, but you have to pay off the loan when you do.",
        factIds: [],
      },
      own: {
        rating: 4,
        why: `You own the car once the ${LOAN_MONTHS}-month loan is paid off, and you can keep driving it payment-free.`,
        factIds: [],
      },
    },
    lease: {
      cost: {
        rating: cost.lease ?? 1,
        why:
          `At the average ${usd(n.leasePayment)} a month, leasing costs about ${usd(n.cost.lease)} over ${yearsText}` +
          (n.overMiles > 0 ? `, including extra-mile fees.` : ".") +
          " You own nothing at the end.",
        factIds: leaseFacts,
      },
      cushion: {
        rating: 5,
        why: "A lease usually needs the least cash up front, so your savings stay intact.",
        factIds: [],
      },
      flex: {
        rating: short ? 4 : 1,
        why: short
          ? "You only want the car for about 3 years, about how long a lease runs."
          : "You'd keep a car longer than a lease runs, and ending a lease early costs extra.",
        factIds: [],
      },
      own: { rating: 1, why: "You hand the car back at the end, with nothing to sell.", factIds: [] },
    },
  };

  return {
    options,
    criteria: [
      { id: "cost", name: `Cost over the ${yearsText} you'd keep it`, weight: 5 },
      { id: "cushion", name: "Savings left for emergencies", weight: savings === "yes" ? 2 : 5 },
      { id: "flex", name: "Freedom to sell or change cars", weight: 2 },
      { id: "own", name: "Owning it at the end", weight: n.years >= 7 ? 4 : n.years <= 3 ? 1 : 3 },
    ],
    cells: Object.fromEntries(options.map((o) => [o.id, cells[o.id as keyof typeof cells]])),
    numbers: [
      {
        id: "price",
        label: `Car price (${n.price.label})`,
        value: n.price.value,
        unit: "usd",
        formula: "Used for cash and loan.",
        factIds: n.price.factIds,
      },
      {
        id: "loan-payment",
        label: "Loan payment, per month",
        value: Math.round(n.payment),
        unit: "usd/month",
        formula: `${usd(n.price.value)} − ${usd(n.down)} down, at ${n.apr}% APR over ${LOAN_MONTHS} months`,
        factIds: [n.aprId, "edmunds-down-payment-new"],
      },
      {
        id: "loan-interest",
        label: `Interest paid in ${yearsText}`,
        value: Math.round(n.interest),
        unit: "usd",
        formula: "Month-by-month amortization of the loan above",
        factIds: [n.aprId],
      },
      {
        id: "depreciation",
        label: `Value lost in ${yearsText} (cash or loan)`,
        value: Math.round(n.depreciation),
        unit: "usd",
        formula: `AAA's average yearly depreciation × ${n.years}`,
        factIds: depFacts,
      },
      {
        id: "lease-total",
        label: `Lease payments in ${yearsText}`,
        value: Math.round(n.cost.lease),
        unit: "usd",
        formula: `Average lease payment × ${n.years * 12} months${n.overMiles > 0 ? ` + ${n.overMiles.toLocaleString("en-US")} extra miles a year × $0.25` : ""}`,
        factIds: leaseFacts,
      },
    ],
  };
}

export const pay: StepSpec = {
  id: "pay",
  built: true,
  n: 4,
  short: "Pay",
  title: "How should you pay?",
  goal: "Choose between cash, a loan, or a lease, by what it really costs you.",
  allOptionIds: ["cash", "loan", "lease"],
  questions: [
    {
      id: "savings",
      prompt: "If you paid the full price in cash, would you still have 3 to 6 months of expenses saved?",
      answers: [
        { id: "yes", label: "Yes", ifText: "you could pay cash and still keep 3 to 6 months of expenses saved" },
        { id: "no", label: "No, or not sure", ifText: "paying cash would drain your emergency savings" },
      ],
      defaultAnswer: "no",
      askIf: (ctx) => ctx.choice("whether") !== "lease",
    },
    {
      id: "credit",
      prompt: "Roughly, what's your credit score?",
      help: "It sets your loan rate. A guess is fine.",
      answers: [
        { id: "excellent", label: "781 or higher", ifText: "your credit score were 781 or higher" },
        { id: "good", label: "661 to 780", ifText: "your credit score were 661 to 780" },
        { id: "fair", label: "601 to 660", ifText: "your credit score were 601 to 660" },
        { id: "low", label: "600 or lower", ifText: "your credit score were 600 or lower" },
        { id: "unsure", label: "Not sure", ifText: "you used the average new-car loan rate" },
      ],
      defaultAnswer: "unsure",
    },
  ],
  uses: ["keep-years", "miles"],
  needed: (ctx) => ctx.choice("whether") !== "nocar",
  model,
  optionBlurb: {
    cash: "Pay the full price from savings and skip interest entirely.",
    loan: "Finance it, with a rate you've lined up before you shop.",
    lease: "Lease it and hand it back at the end of the term.",
  },
  nextStep: (optionId) =>
    optionId === "loan"
      ? "Before you visit a dealer, get pre-approved by a bank or credit union. Then you have a rate the dealer has to beat. Next: where to buy."
      : optionId === "lease"
        ? "Ask for the mileage limit and the per-mile fee in writing before you sign. Next: where to get it."
        : "Agree on the out-the-door price first, then pay. Next: where to buy.",
  against: (id) =>
    ({
      cash: {
        text: "Paying in full can drain the 3 to 6 months of expenses experts say to keep saved.",
        factIds: ["stlouisfed-emergency-fund-low", "stlouisfed-emergency-fund-high"],
      },
      loan: {
        text: "You pay interest, and a dealer can mark up your rate, so get a pre-approval to compare.",
        factIds: ["cfpb-dealer-markup", "cfpb-preapproval"],
      },
      lease: {
        text: "You pay about $617 a month on average and own nothing at the end.",
        factIds: ["experian-lease-payment"],
      },
    })[id]!,
  research,
};
