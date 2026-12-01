// Step 5: where to buy, plus a checklist built from earlier answers. All claims are FTC/CFPB/NHTSA-sourced.

import type { ChecklistItem, Ctx, StepModel, StepSpec } from "../../../lib/engine/types.ts";
import { research as base } from "../research/buy.ts";
import { research as beforeYouBuy } from "../research/before-you-buy.ts";
import { research as cpoRules } from "../research/cpo-rules.ts";
import { choseUsed, cpoCheck, REPAIR_RESERVE, RESERVE_FACTS } from "./which.ts";
import { usd } from "../../../lib/engine/math.ts";

const research = { ...base, facts: [...base.facts, ...[...beforeYouBuy.facts, ...cpoRules.facts].filter((f) => f.status !== "failed")] };

function model(ctx: Ctx): StepModel {
  const used = choseUsed(ctx);
  const avoidHaggling = ctx.answer("haggle") === "avoid";
  const inspect = used && ctx.answer("inspect") === "yes";

  // New: a dealer or online. Used: a dealer, a certified pre-owned (CPO) program, or a private seller.
  // Certified pre-owned only when the car's year and typical mileage fit the maker's sourced rules.
  const cpo = cpoCheck(ctx.choice("which"));
  const options = used
    ? [
        { id: "dealer", name: "A used-car dealer" },
        ...(cpo.eligible ? [{ id: "cpo", name: "Certified pre-owned" }] : []),
        { id: "private", name: "A private seller" },
      ]
    : [
        { id: "dealer", name: "A dealer" },
        { id: "online", name: "An online retailer" },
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
      price: {
        rating: 4,
        why: "A dealer usually asks more than a private seller for the same car, to cover its costs.",
        factIds: ["private-vs-dealer-price"],
      },
      checked: {
        rating: 2,
        why: "A used-car dealer's own checks vary; the Buyers Guide tells you what's covered.",
        factIds: ["ftc-buyers-guide-as-is"],
      },
    },
    cpo: {
      protect: {
        rating: 5,
        why: "The maker certifies the car after a factory-set inspection and typically backs it with a warranty.",
        factIds: ["cpo-what-it-is"],
      },
      fees: {
        rating: 2,
        why: "It's sold through a dealer, so expect the same finance-office add-ons to turn down.",
        factIds: ["ftc-addons-optional"],
      },
      check: {
        rating: 4,
        why: "It's been inspected to the maker's checklist, and you can still bring your own mechanic.",
        factIds: ["cpo-what-it-is", "ftc-independent-inspection"],
      },
      hassle: { rating: 3, why: "A normal dealer purchase, with less risk to manage yourself.", factIds: [] },
      negotiate: { rating: 3, why: "You can negotiate, but the certification itself is part of the price.", factIds: [] },
      price: {
        rating: 3,
        why: "You pay for the certification: about $1,206 more on average than the same models uncertified.",
        factIds: ["cpo-premium"],
      },
      checked: {
        rating: 5,
        why: "It comes already inspected to the maker's checklist.",
        factIds: ["cpo-what-it-is"],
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
      price: { rating: 4, why: "The price is listed up front.", factIds: [] },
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
      negotiate: { rating: 5, why: "You negotiate directly with the owner, with no finance office in between.", factIds: [] },
      price: {
        rating: 5,
        why: "Private sellers have no showroom or staff to pay, so the same car usually costs less.",
        factIds: ["private-vs-dealer-price"],
      },
      checked: { rating: 1, why: "Nobody has checked it but you.", factIds: [] },
    },
  };

  return {
    options,
    criteria: [
      // A mechanic's check before you buy lowers how much you need a way back out.
      { id: "protect", name: "Protection if something's wrong", weight: used && !inspect ? 5 : 3 },
      { id: "fees", name: "Less pressure to add extras", weight: 3 },
      { id: "check", name: "Checking the car before you commit", weight: used ? (inspect ? 5 : 1) : 3 },
      { id: "hassle", name: "Low hassle", weight: avoidHaggling ? 5 : 1 },
      { id: "negotiate", name: "Room to negotiate the price", weight: avoidHaggling ? 1 : 4 },
      ...(used
        ? [
            { id: "price", name: "Price for the same car", weight: 3 },
            { id: "checked", name: "Comes already checked", weight: inspect ? 1 : 5 },
          ]
        : []),
    ],
    cells: Object.fromEntries(options.map((o) => [o.id, cells[o.id as keyof typeof cells]])),
    numbers: [],
    notice: used && !cpo.eligible && ctx.choice("which") ? cpo.reason : undefined,
  };
}

function checklist(optionId: string, ctx: Ctx): ChecklistItem[] {
  const used = choseUsed(ctx);
  const paying = ctx.choice("pay");
  const lease = paying === "lease";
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
      text: "Pay an independent mechanic to inspect it before you buy, typically $132 to $200. A history report is not a substitute.",
      factIds: ["ppi-cost-low", "ppi-cost-high", "ftc-independent-inspection"],
    });
    items.push({
      text: "Test-drive it: check blind spots, listen with the audio off, and watch for pulling, grinding or warning lights.",
      factIds: ["test-drive-checklist"],
    });
    items.push({
      text: `Keep ${usd(REPAIR_RESERVE)} of your budget aside for early repairs. That's our assumption, not a quote.`,
      factIds: RESERVE_FACTS,
    });
    items.push({
      text: "Get a vehicle history report from an approved NMVTIS provider.",
      factIds: ["nmvtis-purpose-providers"],
    });
    if (optionId === "cpo") {
      items.push({
        text: "Make sure it's the maker's certification, not a dealer's own label, and get the warranty terms in writing.",
        factIds: ["cpo-what-it-is"],
      });
    }
    if (optionId === "dealer" || optionId === "cpo") {
      items.push({
        text: "Read the Buyers Guide sticker. \"As is\" means any repairs after the sale are yours.",
        factIds: ["ftc-buyers-guide-as-is"],
      });
    }
  }
  if (optionId === "private") {
    items.push({
      text: "Meet in person and pay at your bank. Anyone asking for a wire transfer or gift cards is running a scam.",
      factIds: ["ftc-no-wire-gift-card"],
    });
    items.push({
      text: "Never pay a deposit before you've seen the car and the title in person.",
      factIds: ["ftc-deposit-scam"],
    });
    items.push({
      text: "In Illinois, file Form RUT-50 and pay the private-sale tax within 30 days ($290 for a 3-year-old car under $15,000).",
      factIds: ["il-private-sale-tax"],
    });
    items.push({
      text: "Then title and register it with the Illinois Secretary of State. We couldn't confirm the current fees, so check ilsos.gov.",
      factIds: [],
    });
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
  allOptionIds: ["dealer", "online", "cpo", "private"],
  questions: [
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
      prompt: "Will you have your own mechanic inspect the car before you buy?",
      answers: [
        { id: "yes", label: "Yes, I'll arrange it", ifText: "you'd arrange your own inspection" },
        { id: "no", label: "No, I'd rather it came checked", ifText: "you wanted the car to come already checked" },
      ],
      defaultAnswer: "yes",
      askIf: (ctx) => choseUsed(ctx),
    },
  ],
  uses: ["new-used"],
  needed: (ctx) => ctx.choice("whether") !== "nocar",
  model,
  usingNote: (ctx) => ({ label: choseUsed(ctx) ? "used" : "new", fromStep: "which", questionId: "new-used" }),
  optionBlurb: {
    cpo: "Buy a car certified by its maker, through one of its dealers.",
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
      cpo: {
        text: "You pay for the certification: CPO cars averaged about $1,206 more than the same models uncertified.",
        factIds: ["cpo-premium"],
      },
    })[id]!,
  research,
};
