// Step 4: cash, loan or lease? Costs over the years you'd keep the car, computed in code.

import type { Ctx, StepModel, StepSpec } from "../../../lib/engine/types.ts";
import { amountsToRatings, interestPaid, loanPayment, usd } from "../../../lib/engine/math.ts";
import { research } from "../research/pay.ts";
import { fact } from "../facts.ts";
import { carPrice, milesFor, yearsKept } from "./shared.ts";
import { choseUsed, chosenModelPrice, REPAIR_RESERVE, RESERVE_FACTS } from "./which.ts";

export const LOAN_MONTHS = 60;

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

/**
 * Value lost while you own it, from KBB's curve (percent of original value lost after N years, years 1-5).
 * A used car (about 3 years old) starts partway down the curve. The curve stops at year 5, so longer
 * spans use the year-5 point and are labelled "at least".
 */
function depreciationLoss(price: number, used: boolean, years: number) {
  const ageAtPurchase = used ? 3 : 0;
  const end = ageAtPurchase + years;
  const lostBy = (y: number) => (y <= 0 ? 0 : fact(`dep-pct-year-${Math.min(y, 5)}`));
  const atLeast = end > 5;
  const remainingAtStart = 100 - lostBy(ageAtPurchase);
  const remainingAtEnd = 100 - lostBy(end);
  const share = (remainingAtStart - remainingAtEnd) / remainingAtStart; // of the price you pay
  const ids = [...new Set([ageAtPurchase, end].filter((y) => y > 0).map((y) => `dep-pct-year-${Math.min(y, 5)}`))];
  return { value: price * share, pct: Math.round(share * 100), atLeast, factIds: ids };
}

const DOWN: Record<string, (price: number) => number> = {
  none: () => 0,
  average: (price) => Math.min(fact("edmunds-down-payment-new"), price),
  fifth: (price) => price * 0.2,
};

/** The loan inputs and results for these answers (also used by the plan's cost block). */
export function numbers(ctx: Ctx) {
  const price = carPrice(ctx, chosenModelPrice);
  const years = yearsKept(ctx);
  const months = years * 12;
  const used = choseUsed(ctx);
  const aprId = (used ? APR_USED : APR_NEW)[ctx.answer("credit")];
  const apr = fact(aprId);
  const downAnswer = ctx.answer("down");
  const down = DOWN[downAnswer](price.value);
  const principal = price.value - down;
  const payment = loanPayment(principal, apr, LOAN_MONTHS);
  const interest = interestPaid(principal, apr, LOAN_MONTHS, months);
  const dep = depreciationLoss(price.value, used, years);
  const depreciation = dep.value;
  const overMiles = Math.max(0, milesFor(ctx) - fact("fed-lease-mileage-low"));
  const leasePayment = fact("experian-lease-payment");
  const leaseTotal = (leasePayment * 12 + overMiles * fact("fed-lease-overage-high")) * years;
  return {
    price,
    years,
    used,
    dep,
    downAnswer,
    rateText: ctx.answer("credit") === "unsure" ? `the ${apr}% average` : `${apr}% for your credit`,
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

// Buy vs lease is decided here, by keep time, miles, down payment and credit; never by how much you
// depend on a car (that was step 1).
const OPTIONS = [
  { id: "cash", name: "Buy it with cash" },
  { id: "loan", name: "Buy it with a loan" },
  { id: "lease", name: "Lease it" },
];

function model(ctx: Ctx): StepModel {
  const n = numbers(ctx);
  const options = OPTIONS;
  const ids = options.map((o) => o.id) as ("cash" | "loan" | "lease")[];
  const cost = amountsToRatings(Object.fromEntries(ids.map((id) => [id, n.cost[id]])));
  const savings = ctx.answer("savings");
  const short = n.years <= 3;
  const yearsText = `${n.years} years`;

  const depFacts = n.dep.factIds;
  const downFacts = n.downAnswer === "average" ? ["edmunds-down-payment-new"] : [];
  const loanFacts = [n.aprId, ...downFacts, ...depFacts, ...n.price.factIds];
  const lostText = `${n.dep.atLeast ? "at least " : ""}${usd(n.depreciation)}`;
  const leaseFacts = ["experian-lease-payment", ...(n.overMiles > 0 ? ["fed-lease-mileage-low", "fed-lease-overage-high"] : [])];

  const cells = {
    cash: {
      cost: {
        rating: cost.cash ?? 1,
        why: `You pay no interest. The car loses ${lostText} of its value over ${yearsText}, by KBB's curve.`,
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
        why: `At ${n.rateText}, a ${LOAN_MONTHS}-month loan costs about ${usd(n.payment)} a month and ${usd(n.interest)} in interest over ${yearsText}.`,
        factIds: loanFacts,
      },
      cushion: {
        rating: n.downAnswer === "none" ? 5 : n.downAnswer === "average" ? 4 : 3,
        why:
          n.downAnswer === "none"
            ? "You put nothing down, so your savings stay put."
            : n.downAnswer === "average"
              ? `Assuming the average down payment of about ${usd(n.down)}, most of your savings stay put.`
              : `Putting 20% down (${usd(n.down)}) uses some savings but shrinks the loan.`,
        factIds: downFacts,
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
        formula: `${usd(n.price.value)} − ${usd(n.down)} down (${n.downAnswer === "average" ? "average down payment, an assumption" : n.downAnswer === "none" ? "nothing down" : "20% down"}), at ${n.apr}% APR (${n.used ? "used" : "new"}-car average for ${n.rateText.includes("average") ? "all borrowers" : "your credit tier"}) over ${LOAN_MONTHS} months`,
        factIds: [n.aprId, ...downFacts],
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
        label: `Value lost in ${yearsText} (cash or loan)${n.dep.atLeast ? ", at least" : ""}`,
        value: Math.round(n.depreciation),
        unit: "usd",
        formula: `${usd(n.price.value)} × ${n.dep.pct}%: KBB's depreciation curve for ${n.used ? "a 3-year-old car kept" : "a new car kept"} ${n.years} years${n.dep.atLeast ? ". The curve stops at 5 years, so this is a floor" : ""}`,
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
      id: "keep-years",
      prompt: "How long would you keep the car?",
      answers: [
        { id: "short", label: "3 years or less", ifText: "you only kept it 3 years or less" },
        { id: "mid", label: "4–6 years", ifText: "you kept it 4–6 years" },
        { id: "long", label: "7 years or more", ifText: "you kept it 7 years or more" },
      ],
      defaultAnswer: "mid",
    },
    {
      id: "savings",
      prompt: "If you paid the full price in cash, would you still have 3 to 6 months of expenses saved?",
      answers: [
        { id: "yes", label: "Yes", ifText: "you could pay cash and still keep 3 to 6 months of expenses saved" },
        { id: "no", label: "No, or not sure", ifText: "paying cash would drain your emergency savings" },
      ],
      defaultAnswer: "no",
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
    {
      id: "down",
      prompt: "If you took a loan, how much would you put down?",
      answers: [
        { id: "none", label: "Nothing", ifText: "you put nothing down" },
        { id: "average", label: "About $5,500 (typical)", ifText: "you put down about $5,500" },
        { id: "fifth", label: "About 20% of the price", ifText: "you put down 20%" },
      ],
      defaultAnswer: "average",
    },
  ],
  uses: ["miles"],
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
  // Used cars (and every low budget, which is used only): a short before-you-buy list.
  checklist: (_optionId, ctx) =>
    choseUsed(ctx)
      ? [
          {
            text: `Keep ${usd(REPAIR_RESERVE)} aside for early repairs, out of what you spend on the car. Our assumption, not a quote.`,
            factIds: RESERVE_FACTS,
          },
          {
            text: "Pay for an independent inspection, typically $132 to $200, before you pay for the car.",
            factIds: ["ppi-cost-low", "ppi-cost-high"],
          },
        ]
      : [],
  research,
};
