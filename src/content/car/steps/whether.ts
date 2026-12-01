// Step 1: do you need a car of your own at all? Decided only by how much you depend on one.
// Buy vs lease is not decided here; that's step 4 (pay), driven by keep time, miles, down payment and credit.

import type { Ctx, StepModel, StepSpec } from "../../../lib/engine/types.ts";
import { amountsToRatings, usd } from "../../../lib/engine/math.ts";
import { research } from "../research/whether.ts";
import { fact } from "../facts.ts";

/** Owning a car per month at a typical 12,200 miles a year (AAA's averages, KBB's typical mileage). */
function carMonthly(): number {
  const miles = fact("kbb-miles-per-driver");
  const perMile = fact("aaa-fuel-per-mile") + fact("aaa-maintenance-per-mile");
  const year =
    fact("aaa-depreciation-per-year") +
    fact("aaa-insurance-per-year") +
    fact("aaa-finance-charges-per-year") +
    fact("aaa-license-registration-taxes-per-year") +
    perMile * miles;
  return year / 12;
}

const OWN_FACTS = [
  "aaa-depreciation-per-year",
  "aaa-insurance-per-year",
  "aaa-finance-charges-per-year",
  "aaa-license-registration-taxes-per-year",
  "aaa-fuel-per-mile",
  "aaa-maintenance-per-mile",
  "kbb-miles-per-driver",
];
const COMMUTE = ["commute-minutes-drive-alone", "commute-minutes-public-transit"];

/** Which car-free mix fits the answers. */
export function carFreeMode(ctx: Ctx): string {
  const transit = ctx.answer("transit");
  const days = ctx.answer("drive-days");
  if (transit === "yes") return days === "few" ? "transit, plus car-share for the odd trip" : "transit";
  if (transit === "partly") return "transit plus rideshare";
  return "rideshare or car-share";
}

function model(ctx: Ctx): StepModel {
  const days = ctx.answer("drive-days");
  const transit = ctx.answer("transit");
  const dependence = days === "few" ? 1 : days === "most" ? 5 : 3;
  const own = carMonthly();
  const pass = fact("cta-30-day-pass");
  const cost = amountsToRatings({ car: own, nocar: pass });

  return {
    options: [
      { id: "car", name: "Get a car" },
      { id: "nocar", name: `No car: ${carFreeMode(ctx)}` },
    ],
    criteria: [
      { id: "access", name: "Getting where you need to go", weight: dependence },
      { id: "schedule", name: "Going on your own schedule", weight: dependence },
      { id: "cost", name: "Monthly cost", weight: 3 },
    ],
    cells: {
      car: {
        access: { rating: 5, why: "A car of your own goes anywhere, any time.", factIds: [] },
        schedule: {
          rating: 5,
          why: "You leave when you like, and driving commutes average far shorter than transit.",
          factIds: COMMUTE,
        },
        cost: {
          rating: cost.car,
          why: `Owning costs about ${usd(own)} a month at a typical 12,200 miles, by AAA's averages.`,
          factIds: OWN_FACTS,
        },
      },
      nocar: {
        access: {
          rating: transit === "yes" ? 4 : transit === "partly" ? 2 : 1,
          why:
            transit === "yes"
              ? "Transit, walking or biking gets you where you go most days."
              : transit === "partly"
                ? "Transit covers some trips; you'd pay for rides for the rest."
                : "Transit doesn't reach where you go, so you'd rely on rides or car-share.",
          factIds: [],
        },
        schedule: {
          rating: transit === "yes" ? 3 : transit === "partly" ? 2 : 1,
          why: "You go by timetables or wait for a ride, and transit commutes run longer.",
          factIds: COMMUTE,
        },
        cost: {
          rating: cost.nocar,
          why: `A monthly transit pass costs about ${usd(pass)} (Chicago's CTA). Rides and car-share come on top.`,
          factIds: ["cta-30-day-pass", "wmata-monthly-pass-low", "wmata-monthly-pass-high"],
        },
      },
    },
    numbers: [
      {
        id: "car-monthly",
        label: "Owning a car, per month",
        value: Math.round(own),
        unit: "usd/month",
        formula: "(AAA depreciation + insurance + finance + fees per year + (fuel + maintenance per mile) × 12,200 typical miles) ÷ 12",
        factIds: OWN_FACTS,
      },
      {
        id: "nocar-monthly",
        label: "No car, per month (transit pass only)",
        value: pass,
        unit: "usd/month",
        formula: "Chicago CTA 30-day pass. Rides and car-share not included: we found no reliable average.",
        factIds: ["cta-30-day-pass"],
      },
    ],
  };
}

export const whether: StepSpec = {
  id: "whether",
  built: true,
  n: 1,
  short: "Whether",
  title: "Do you need a car of your own?",
  goal: "Decide whether you need your own car, or can get by without one.",
  allOptionIds: ["car", "nocar"],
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
        { id: "yes", label: "Yes, easily", ifText: "you could easily get around without one" },
        { id: "partly", label: "Some trips", ifText: "transit covered only some trips" },
        { id: "no", label: "Not really", ifText: "you couldn't get around without one" },
      ],
      defaultAnswer: "partly",
    },
  ],
  uses: [],
  needed: () => true,
  model,
  conflict: (ctx) => {
    const days = ctx.answer("drive-days");
    const transit = ctx.answer("transit");
    if (days === "most" && transit === "yes")
      return "you need a car 4 or more days a week, but you can easily get around without one.";
    if (days === "few" && transit === "no")
      return "you rarely need a car, but you can't get around without one.";
    return undefined;
  },
  secondary: (leader) =>
    leader === "nocar" ? { label: "Explore buying a car anyway", optionId: "car", next: "when" } : undefined,
  optionBlurb: {
    car: "You need a car of your own. Next, we'll work out when, which one, and how to pay.",
    nocar: "Skip owning one, and use the mix that fits how you get around.",
  },
  nextStep: (optionId) =>
    optionId === "nocar"
      ? "Try a month car-free: get a monthly pass and write down every ride or rental you pay for. If those add up to more than a car would cost, come back and choose again."
      : "Next, decide when to get it.",
  against: (id) =>
    id === "car"
      ? {
          text: "It's the priciest way to get around: AAA puts a new car at $12,863 a year, $4,422 of it lost value.",
          factIds: ["aaa-annual-cost-new-car", "aaa-depreciation-per-year"],
        }
      : {
          text: "Transit is slower: one study of Census data puts the average transit commute at 49.5 minutes, against 26.5 by car.",
          factIds: ["commute-minutes-public-transit", "commute-minutes-drive-alone"],
        },
  research,
};
