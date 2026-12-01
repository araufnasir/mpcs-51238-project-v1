// Step 1: car or no car? Monthly costs are computed from AAA's published averages.

import type { Ctx, StepModel, StepSpec } from "../../../lib/engine/types.ts";
import { amountsToRatings, usd } from "../../../lib/engine/math.ts";
import { research } from "../research/whether.ts";
import { fact } from "../facts.ts";

/** Miles a year for each answer. "typical" uses KBB's per-driver average. */
export function milesFor(ctx: Ctx): number {
  const a = ctx.answer("miles");
  if (a === "low") return 8000;
  if (a === "high") return fact("aaa-miles-per-year-assumed"); // AAA's 15,000
  return fact("kbb-miles-per-driver");
}

function costs(ctx: Ctx) {
  const miles = milesFor(ctx);
  const perMile = fact("aaa-fuel-per-mile") + fact("aaa-maintenance-per-mile");
  const insurance = fact("aaa-insurance-per-year");
  const license = fact("aaa-license-registration-taxes-per-year");
  const buyYear =
    fact("aaa-depreciation-per-year") + insurance + fact("aaa-finance-charges-per-year") + license + perMile * miles;
  const overMiles = Math.max(0, miles - fact("lease-mileage-limit-low"));
  const leaseMonth =
    fact("experian-new-lease-payment") +
    (insurance + license + perMile * miles + overMiles * fact("lease-excess-mile-high")) / 12;
  return {
    miles,
    buy: buyYear / 12,
    lease: leaseMonth,
    nocar: fact("cta-30-day-pass"),
    overMiles,
  };
}

function model(ctx: Ctx): StepModel {
  const c = costs(ctx);
  const cost = amountsToRatings({ buy: c.buy, lease: c.lease, nocar: c.nocar });

  const days = ctx.answer("drive-days");
  const accessWeight = days === "few" ? 2 : days === "most" ? 5 : 3;
  const transit = ctx.answer("transit");
  const nocarAccess = transit === "yes" ? 4 : transit === "partly" ? 2 : 1;
  const leaseAccess = ctx.answer("miles") === "high" ? 2 : ctx.answer("miles") === "low" ? 5 : 4;
  const keep = ctx.answer("keep-years");
  const valueWeight = keep === "short" ? 1 : keep === "long" ? 5 : 3;
  const leaseFlex = keep === "short" ? 4 : 2;

  const commute = ["commute-minutes-drive-alone", "commute-minutes-public-transit"];
  return {
    options: [
      { id: "buy", name: "Buy a car" },
      { id: "lease", name: "Lease a car" },
      { id: "nocar", name: "No car" },
    ],
    criteria: [
      { id: "cost", name: "Monthly cost", weight: 3 },
      { id: "access", name: "Getting where you need to go", weight: accessWeight },
      { id: "flex", name: "Freedom to change your mind", weight: 2 },
      { id: "value", name: "Something to show for it at the end", weight: valueWeight },
      { id: "upkeep", name: "Little upkeep hassle", weight: 3 },
    ],
    cells: {
      buy: {
        cost: {
          rating: cost.buy,
          why: `Owning costs about ${usd(c.buy)} a month all-in at ${c.miles.toLocaleString("en-US")} miles a year, by AAA's averages.`,
          factIds: [
            "aaa-depreciation-per-year",
            "aaa-insurance-per-year",
            "aaa-finance-charges-per-year",
            "aaa-license-registration-taxes-per-year",
            "aaa-fuel-per-mile",
            "aaa-maintenance-per-mile",
          ],
        },
        access: {
          rating: 5,
          why: "A car of your own goes anywhere, any time. Driving commutes average far shorter than transit.",
          factIds: commute,
        },
        flex: { rating: 4, why: "You can sell the car whenever your plans change.", factIds: [] },
        value: { rating: 5, why: "You own the car, so it's worth something when you sell it.", factIds: [] },
        upkeep: {
          rating: 3,
          why: "Repairs are yours once the warranty ends, so AAA suggests budgeting for them monthly.",
          factIds: ["aaa-repair-budget-monthly"],
        },
      },
      lease: {
        cost: {
          rating: cost.lease,
          why:
            `Leasing costs about ${usd(c.lease)} a month, with insurance, fuel and upkeep.` +
            (c.overMiles > 0
              ? ` Driving past a 12,000-mile limit adds up to ${usd((c.overMiles * fact("lease-excess-mile-high")) / 12)} a month.`
              : ""),
          factIds: [
            "experian-new-lease-payment",
            "aaa-insurance-per-year",
            "aaa-license-registration-taxes-per-year",
            "aaa-fuel-per-mile",
            "aaa-maintenance-per-mile",
            ...(c.overMiles > 0 ? ["lease-mileage-limit-low", "lease-excess-mile-high"] : []),
          ],
        },
        access: {
          rating: leaseAccess,
          why:
            leaseAccess >= 4
              ? "A leased car goes anywhere, and your driving fits a typical mileage limit."
              : "A leased car goes anywhere, but you'd go over a typical mileage limit and pay per mile.",
          factIds: ["lease-mileage-limit-low", "lease-mileage-limit-high", "lease-excess-mile-low", "lease-excess-mile-high"],
        },
        flex: {
          rating: leaseFlex,
          why:
            leaseFlex >= 4
              ? "You only want a car for a few years, which is about how long a lease runs."
              : "A lease locks you in for its full term, and ending early usually costs extra.",
          factIds: [],
        },
        value: { rating: 1, why: "You hand the car back at the end, with nothing to sell.", factIds: [] },
        upkeep: { rating: 5, why: "You always drive a newer car, so big repairs are less likely.", factIds: [] },
      },
      nocar: {
        cost: {
          rating: cost.nocar,
          why: `A monthly transit pass costs about ${usd(c.nocar)} (Chicago's CTA), far less than a car. Rides and rentals come on top.`,
          factIds: ["cta-30-day-pass", "wmata-monthly-pass-low", "wmata-monthly-pass-high"],
        },
        access: {
          rating: nocarAccess,
          why:
            transit === "yes"
              ? "Transit, walking or biking gets you where you go most days, though trips take longer."
              : transit === "partly"
                ? "Transit covers only some of your trips, so you'd pay for rides or rentals for the rest."
                : "Transit doesn't get you where you go, which makes daily life without a car hard.",
          factIds: commute,
        },
        flex: { rating: 5, why: "No car means nothing to sell or hand back if your life changes.", factIds: [] },
        value: { rating: 3, why: "You own nothing, but you also lose nothing to depreciation.", factIds: ["aaa-depreciation-per-year"] },
        upkeep: { rating: 4, why: "No car to fix, but you live by transit schedules.", factIds: [] },
      },
    },
    numbers: [
      {
        id: "buy-monthly",
        label: "Owning, per month",
        value: Math.round(c.buy),
        unit: "usd/month",
        formula: `(AAA depreciation + insurance + finance + fees per year + (fuel + maintenance per mile) × ${c.miles.toLocaleString("en-US")} miles) ÷ 12`,
        factIds: ["aaa-depreciation-per-year", "aaa-insurance-per-year", "aaa-finance-charges-per-year", "aaa-license-registration-taxes-per-year", "aaa-fuel-per-mile", "aaa-maintenance-per-mile"],
      },
      {
        id: "lease-monthly",
        label: "Leasing, per month",
        value: Math.round(c.lease),
        unit: "usd/month",
        formula: `Average lease payment + (AAA insurance + fees + (fuel + maintenance per mile) × ${c.miles.toLocaleString("en-US")} miles${c.overMiles > 0 ? ` + ${c.overMiles.toLocaleString("en-US")} miles over the limit × $0.25` : ""}) ÷ 12`,
        factIds: ["experian-new-lease-payment", "aaa-insurance-per-year", "aaa-license-registration-taxes-per-year", "aaa-fuel-per-mile", "aaa-maintenance-per-mile", "lease-mileage-limit-low", "lease-excess-mile-high"],
      },
      {
        id: "nocar-monthly",
        label: "No car, per month (transit pass only)",
        value: c.nocar,
        unit: "usd/month",
        formula: "Chicago CTA 30-day pass. Rides and rentals not included.",
        factIds: ["cta-30-day-pass"],
      },
    ],
  };
}

const AGAINST: Record<string, { text: string; factIds: string[] }> = {
  buy: {
    text: "It's the priciest way to get around: AAA puts a new car at $12,863 a year, $4,422 of it lost value.",
    factIds: ["aaa-annual-cost-new-car", "aaa-depreciation-per-year"],
  },
  lease: {
    text: "You pay about $617 a month and own nothing at the end. Going over the mileage cap costs 10 to 25 cents a mile.",
    factIds: ["experian-new-lease-payment", "lease-excess-mile-low", "lease-excess-mile-high"],
  },
  nocar: {
    text: "Transit is slower: one study of Census data puts the average transit commute at 49.5 minutes, against 26.5 by car.",
    factIds: ["commute-minutes-public-transit", "commute-minutes-drive-alone"],
  },
};

export const whether: StepSpec = {
  id: "whether",
  built: true,
  n: 1,
  short: "Whether",
  title: "Do you need a car at all?",
  goal: "Decide between buying, leasing, or getting by without a car.",
  allOptionIds: ["buy", "lease", "nocar"],
  questions: [
    {
      id: "drive-days",
      prompt: "How many days a week would you actually need a car?",
      answers: [
        { id: "few", label: "0–1 days", ifText: "you only needed a car a day a week or less" },
        { id: "some", label: "2–3 days", ifText: "you needed a car 2–3 days a week" },
        { id: "most", label: "4 or more days", ifText: "you needed a car most days" },
      ],
      defaultAnswer: "some",
    },
    {
      id: "transit",
      prompt: "Can you get where you go most days without a car?",
      help: "Transit, walking or biking.",
      answers: [
        { id: "yes", label: "Yes, easily", ifText: "transit covered most of your trips" },
        { id: "partly", label: "Some trips", ifText: "transit covered only some trips" },
        { id: "no", label: "Not really", ifText: "transit didn't reach where you go" },
      ],
      defaultAnswer: "partly",
    },
    {
      id: "miles",
      prompt: "If you had a car, about how many miles a year would you drive?",
      help: "The typical US driver drives about 12,000.",
      answers: [
        { id: "low", label: "Under 8,000", ifText: "you drove under 8,000 miles a year" },
        { id: "typical", label: "About 12,000", ifText: "you drove about 12,000 miles a year" },
        { id: "high", label: "15,000 or more", ifText: "you drove 15,000 or more miles a year" },
      ],
      defaultAnswer: "typical",
    },
    {
      id: "keep-years",
      prompt: "How long would you keep a car?",
      answers: [
        { id: "short", label: "3 years or less", ifText: "you only wanted a car for 3 years or less" },
        { id: "mid", label: "4–6 years", ifText: "you kept a car 4–6 years" },
        { id: "long", label: "7 years or more", ifText: "you kept a car 7 years or more" },
      ],
      defaultAnswer: "mid",
    },
  ],
  uses: [],
  needed: () => true,
  model,
  optionBlurb: {
    buy: "Buy a car and keep it as long as it serves you.",
    lease: "Lease a new car for a few years.",
    nocar: "Skip the car: transit, walking or biking, plus a ride or rental when you need one.",
  },
  nextStep: (optionId) =>
    optionId === "nocar"
      ? "Try a month car-free: get a monthly pass and write down every ride or rental you pay for. If those add up to more than a car would cost, come back and choose again."
      : "Next, decide when to get it.",
  against: (id) => AGAINST[id],
  research,
};
