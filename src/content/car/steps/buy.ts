// Step 5: where to buy, plus a checklist built from earlier answers. All claims are FTC/CFPB/NHTSA-sourced.

import type { ChecklistItem, Ctx, StepModel, StepSpec } from "../../../lib/engine/types.ts";
import { research } from "../research/buy.ts";

function model(ctx: Ctx): StepModel {
  const used = ctx.answer("condition") === "used";
  const avoidHaggling = ctx.answer("haggle") === "avoid";
  const inspect = ctx.answer("inspect") === "yes";

  const options = [
    { id: "dealer", name: "A dealer" },
    { id: "online", name: "An online retailer" },
    ...(used ? [{ id: "private", name: "A private seller" }] : []),
  ];

  const cells = {
    dealer: {
      protect: {
        rating: 3,
        why: used
          ? "A dealer's Buyers Guide tells you if a used car is sold \"as is\" or with a warranty. There's still no federal right to return it."
          : "A new car comes with the maker's warranty, but there's no federal right to cancel once you sign.",
        factIds: used ? ["ftc-buyers-guide-threshold", "ftc-buyers-guide-as-is", "ftc-no-federal-cooling-off"] : ["ftc-no-federal-cooling-off"],
      },
      fees: {
        rating: 2,
        why: "The finance office is where costly optional add-ons appear, so you have to push back.",
        factIds: ["ftc-addons-optional", "cfpb-addons-optional-taxes-fixed"],
      },
      check: {
        rating: 5,
        why: "You can see the car, test-drive it, and have your own mechanic inspect it before you sign.",
        factIds: ["ftc-independent-inspection"],
      },
      hassle: {
        rating: 2,
        why: "Expect to negotiate the price and turn down extras, ideally with an out-the-door quote in writing.",
        factIds: ["ftc-out-the-door-in-writing"],
      },
      negotiate: {
        rating: 4,
        why: "You can get written out-the-door quotes from several dealers and play them against each other.",
        factIds: ["ftc-out-the-door-in-writing"],
      },
    },
    online: {
      protect: {
        rating: 5,
        why: "Carvana, for example, gives you 7 days and 400 miles to return the car, then $1 for each extra mile.",
        factIds: ["carvana-return-days", "carvana-return-miles", "carvana-over-mile-fee"],
      },
      fees: { rating: 4, why: "The price is listed up front, with less face-to-face pressure to add extras.", factIds: [] },
      check: {
        rating: 2,
        why: "You first see the car at delivery, so the inspection has to happen inside the return window.",
        factIds: ["carvana-return-days", "ftc-independent-inspection"],
      },
      hassle: { rating: 5, why: "No haggling and no showroom: you order online and the car comes to you.", factIds: [] },
      negotiate: { rating: 1, why: "The listed price is the price; there's little room to negotiate.", factIds: [] },
    },
    private: {
      protect: {
        rating: 1,
        why: "Nobody has to take the car back: federal law gives no right to cancel, and there's no dealer to go back to.",
        factIds: ["ftc-no-federal-cooling-off"],
      },
      fees: { rating: 5, why: "No finance office and no add-ons, just the price you agree on.", factIds: [] },
      check: {
        rating: 4,
        why: "You can usually bring your own mechanic and get an NMVTIS history report.",
        factIds: ["ftc-independent-inspection", "nmvtis-purpose-providers"],
      },
      hassle: { rating: 2, why: "You handle the title, payment and paperwork yourself.", factIds: [] },
      negotiate: { rating: 5, why: "You negotiate directly with the owner, with no dealer markup or finance office in between.", factIds: [] },
    },
  };

  return {
    options,
    criteria: [
      // A mechanic's check before you buy lowers how much you need a way back out.
      { id: "protect", name: "Protection if something's wrong", weight: used && !inspect ? 5 : 3 },
      { id: "fees", name: "Less pressure to add extras", weight: 3 },
      { id: "check", name: "Checking the car before you commit", weight: inspect ? 5 : 1 },
      { id: "hassle", name: "Low hassle", weight: avoidHaggling ? 5 : 1 },
      { id: "negotiate", name: "Room to negotiate the price", weight: avoidHaggling ? 1 : 4 },
    ],
    cells: Object.fromEntries(options.map((o) => [o.id, cells[o.id as keyof typeof cells]])),
    numbers: [],
  };
}

function checklist(optionId: string, ctx: Ctx): ChecklistItem[] {
  const used = ctx.answer("condition") === "used";
  const paying = ctx.choice("pay");
  const lease = paying === "lease" || ctx.choice("whether") === "lease";
  const items: ChecklistItem[] = [
    {
      text: "Get the out-the-door price in writing, with taxes and fees included, before you go. Compare sellers on that number.",
      factIds: ["ftc-out-the-door-in-writing"],
    },
  ];
  if (paying === "loan") {
    items.push({
      text: "Bring your loan pre-approval. Take the seller's financing only if it beats your rate.",
      factIds: ["ftc-preapproved-financing"],
    });
  }
  if (paying !== "cash") {
    items.push({
      text: "Judge the deal by its total cost, not the monthly payment. Low payments often hide a longer, pricier loan.",
      factIds: ["ftc-total-cost-not-monthly"],
    });
  }
  if (lease) {
    items.push({
      text: "Get the lease's yearly mileage limit and per-mile fee in writing.",
      factIds: ["fed-lease-mileage-low", "fed-lease-overage-low", "fed-lease-overage-high"],
    });
  }
  if (optionId !== "private") {
    items.push({
      text: "Say no to add-ons you didn't ask for, like gap insurance or rustproofing. They're optional and negotiable. Taxes, title and registration fees aren't.",
      factIds: ["ftc-addons-optional", "cfpb-addons-optional-taxes-fixed"],
    });
  }
  if (used) {
    items.push({
      text: "Pay an independent mechanic to inspect the car. A history report is not a substitute.",
      factIds: ["ftc-independent-inspection"],
    });
    items.push({
      text: "Get a vehicle history report from an approved NMVTIS provider.",
      factIds: ["nmvtis-purpose-providers"],
    });
    if (optionId === "dealer") {
      items.push({
        text: "Read the Buyers Guide sticker. \"As is\" means any repairs after the sale are yours.",
        factIds: ["ftc-buyers-guide-as-is"],
      });
    }
  }
  if (optionId === "online") {
    items.push({
      text: "Book an inspection for the day it arrives. Carvana's window, for example, is 7 days and 400 miles, then $1 a mile.",
      factIds: ["carvana-return-days", "carvana-return-miles", "carvana-over-mile-fee"],
    });
  }
  items.push({
    text: "Look up the VIN for open recalls on NHTSA's site. About 29.3 million vehicles were recalled in 2024.",
    factIds: ["nhtsa-vehicles-recalled-2024"],
  });
  items.push({
    text: "Don't sign until you're sure. There's no federal 3-day right to cancel a car purchase.",
    factIds: ["ftc-no-federal-cooling-off"],
  });
  return items;
}

export const buy: StepSpec = {
  id: "buy",
  built: true,
  n: 5,
  short: "Buy",
  title: "Where and how should you buy?",
  goal: "Know where to buy and what to check before you sign.",
  allOptionIds: ["dealer", "online", "private"],
  questions: [
    {
      id: "condition",
      prompt: "New or used?",
      answers: [
        { id: "new", label: "New", ifText: "you were buying new" },
        { id: "used", label: "Used", ifText: "you were buying used" },
      ],
      defaultAnswer: "used",
    },
    {
      id: "haggle",
      prompt: "How do you feel about negotiating in person?",
      answers: [
        { id: "fine", label: "I can hold my ground", ifText: "you were comfortable negotiating in person" },
        { id: "avoid", label: "I'd rather not", ifText: "you'd rather skip in-person negotiating" },
      ],
      defaultAnswer: "fine",
    },
    {
      id: "inspect",
      prompt: "Do you want a mechanic to look at the car before you commit?",
      answers: [
        { id: "yes", label: "Yes, that matters to me", ifText: "a mechanic's check before you commit mattered to you" },
        { id: "no", label: "Not essential", ifText: "a mechanic's check up front wasn't essential" },
      ],
      defaultAnswer: "yes",
    },
  ],
  uses: [],
  needed: (ctx) => ctx.choice("whether") !== "nocar",
  model,
  optionBlurb: {
    dealer: "Buy from a dealer, with the price agreed in writing first.",
    online: "Buy from an online retailer and use the return window to have it checked.",
    private: "Buy from a private seller, after your own mechanic has checked the car.",
  },
  nextStep: () => "Work through the checklist above, and don't sign until every item is done.",
  checklist,
  against: (id) =>
    ({
      dealer: {
        text: "There's no federal right to return the car, and the finance office is where costly add-ons appear.",
        factIds: ["ftc-no-federal-cooling-off", "ftc-addons-optional"],
      },
      online: {
        text: "Your safety net is a short return window: Carvana, for example, gives 7 days and 400 miles.",
        factIds: ["carvana-return-days", "carvana-return-miles"],
      },
      private: {
        text: "You get the least protection: no federal right to cancel, and no dealer to go back to.",
        factIds: ["ftc-no-federal-cooling-off"],
      },
    })[id]!,
  research,
};
