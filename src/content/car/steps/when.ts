// Step 2: now, within ~3 months, or wait 6+ months? Market trends and repair costs are sourced.

import type { Ctx, StepModel, StepSpec } from "../../../lib/engine/types.ts";
import { research } from "../research/when.ts";

function model(ctx: Ctx): StepModel {
  const car = ctx.answer("current-car"); // none | failing | fine
  const change = ctx.answer("life-change") === "yes";
  const repairs = ["carmd-check-engine-repair-2025", "aaa-transmission-replacement-high", "aaa-repair-budget-monthly"];
  const flat = ["kbb-atp-yoy-oct-2026", "fed-g19-new-car-loan-60mo-latest", "fed-g19-new-car-loan-60mo-year-ago"];

  const waitingCost = {
    now: {
      rating: 5,
      why:
        car === "failing"
          ? "Replacing an unreliable car now stops the repair bills: a check-engine fix averaged $554 in 2025."
          : car === "none"
            ? "You stop paying for the workarounds you use without a car."
            : "Nothing to lose by waiting, but nothing gained either: your car runs fine.",
      factIds: car === "failing" ? ["carmd-check-engine-repair-2025"] : [],
    },
    soon: {
      rating: car === "fine" ? 4 : 3,
      why:
        car === "failing"
          ? "A few more months of an unreliable car is fine only if it's safe. AAA suggests budgeting $103 a month for upkeep."
          : car === "none"
            ? "A few more months of getting by without a car, while you shop properly."
            : "Your car runs fine, so a few months of shopping costs you little.",
      factIds: car === "failing" ? ["aaa-repair-budget-monthly"] : [],
    },
    wait: {
      rating: car === "failing" ? 1 : car === "none" ? 2 : 4,
      why:
        car === "failing"
          ? "Six more months of an aging car can bring a big bill: a transmission replacement can cost up to $6,000."
          : car === "none"
            ? "Six more months of getting by without the car you've decided you need."
            : "Your car runs fine, so waiting costs you mostly normal upkeep.",
      factIds: car === "failing" ? repairs : car === "fine" ? ["aaa-repair-budget-monthly"] : [],
    },
  };

  return {
    options: [
      { id: "now", name: "Get it now" },
      { id: "soon", name: "Get it within about 3 months" },
      { id: "wait", name: "Wait 6 months or more" },
    ],
    criteria: [
      { id: "waiting", name: "What waiting costs you", weight: 4 },
      { id: "market", name: "Where prices and rates are heading", weight: 3 },
      { id: "shop", name: "Time to shop around", weight: car === "failing" ? 2 : car === "none" ? 3 : 4 },
      { id: "room", name: "Room to see how your life changes", weight: change ? 5 : 1 },
      { id: "need", name: "Having a car when you need it", weight: car === "failing" ? 5 : car === "none" ? 4 : 1 },
    ],
    cells: {
      now: {
        waiting: waitingCost.now,
        market: {
          rating: 4,
          why: "Prices rose only 2.1% in a year, and loan rates barely moved (7.54%, from 7.64%).",
          factIds: flat,
        },
        shop: { rating: 2, why: "Buying in a hurry leaves little time to compare written quotes.", factIds: [] },
        room: { rating: 1, why: "You lock in a choice before you know what changes.", factIds: [] },
        need: { rating: 5, why: "You have a car right away.", factIds: [] },
      },
      soon: {
        waiting: waitingCost.soon,
        market: {
          rating: 5,
          why: "A few weeks of shopping lets you compare incentives, which averaged $3,490 in October 2026.",
          factIds: ["kbb-incentive-pct-oct-2026"],
        },
        shop: { rating: 5, why: "Enough time to get several out-the-door quotes without stretching it out.", factIds: [] },
        room: { rating: 2, why: "A little time to see how things settle before you commit.", factIds: [] },
        need: { rating: 3, why: "You'll have a car within a season.", factIds: [] },
      },
      wait: {
        waiting: waitingCost.wait,
        market: {
          rating: 3,
          why: "Waiting for a price drop may not pay off: tariffs have no end date and prices have stayed flat.",
          factIds: ["kbb-tariff-no-sunset", "kbb-waiting-may-not-pay-off"],
        },
        shop: { rating: 4, why: "Plenty of time to research, though more time doesn't mean a better price.", factIds: ["kbb-waiting-may-not-pay-off"] },
        room: { rating: 5, why: "You'll know what you really need once the change has happened.", factIds: [] },
        need: { rating: 1, why: "You go without the car for six months or more.", factIds: [] },
      },
    },
    numbers: [],
  };
}

export const when: StepSpec = {
  id: "when",
  built: true,
  n: 2,
  short: "When",
  title: "When should you get it?",
  goal: "Decide whether to get it now, within a few months, or later.",
  allOptionIds: ["now", "soon", "wait"],
  questions: [
    {
      id: "current-car",
      prompt: "What are you driving today?",
      answers: [
        { id: "none", label: "Nothing, I get by without one", ifText: "you had no car today" },
        { id: "failing", label: "A car that's getting unreliable", ifText: "your current car were getting unreliable" },
        { id: "fine", label: "A car that runs fine", ifText: "your current car ran fine" },
      ],
      defaultAnswer: "fine",
    },
    {
      id: "life-change",
      prompt: "Could your needs change in the next few months?",
      help: "A move, a new job, a new baby.",
      answers: [
        { id: "yes", label: "Yes, probably", ifText: "your needs were likely to change soon" },
        { id: "no", label: "Not that I know of", ifText: "nothing big were about to change" },
      ],
      defaultAnswer: "no",
    },
  ],
  uses: [],
  needed: (ctx) => ctx.choice("whether") !== "nocar",
  model,
  optionBlurb: {
    now: "Start shopping this week and buy within a few weeks.",
    soon: "Give yourself about three months to compare written quotes, then buy.",
    wait: "Hold off for six months or more and revisit when things settle.",
  },
  nextStep: (optionId) =>
    optionId === "wait"
      ? "Put a date in your calendar six months from now to come back. Meanwhile, you can still pick the car and plan how to pay."
      : "Next: pick the car.",
  against: (id) =>
    ({
      now: {
        text: "Prices are at a record $51,109 on average, and loan rates are still around 7.5%.",
        factIds: ["kbb-atp-oct-2026", "fed-g19-new-car-loan-60mo-latest"],
      },
      soon: {
        text: "KBB says waiting for a better deal may not pay off, and tariffs have no end date.",
        factIds: ["kbb-waiting-may-not-pay-off", "kbb-tariff-no-sunset"],
      },
      wait: {
        text: "An aging car can surprise you: a check-engine fix averaged $554 in 2025, and a transmission can cost up to $6,000.",
        factIds: ["carmd-check-engine-repair-2025", "aaa-transmission-replacement-high"],
      },
    })[id]!,
  research,
};
