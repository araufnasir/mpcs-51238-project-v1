// Step 3: which model, new or ~3 years old, within your budget? 5-year cost in code.
// Model-specific: price (MSRP + destination, or CarGurus' average used price) and EPA fuel economy.
// Insurance and maintenance are AAA segment averages (assumptions); depreciation is KBB's curve, for context.

import type { Ctx, StepModel, StepSpec } from "../../../lib/engine/types.ts";
import { amountsToRatings, usd } from "../../../lib/engine/math.ts";
import { research } from "../research/which.ts";
import { fact, maybeFact } from "../facts.ts";
import { milesFor } from "./shared.ts";
import type { Price } from "./shared.ts";

const YEARS = 5;

export type Segment = "compact-car" | "compact-suv" | "ev";
type CarModel = { id: string; name: string; seg: Segment; usedFact: string; usedYear: number };

export const MODELS: CarModel[] = [
  { id: "corolla", name: "Toyota Corolla", seg: "compact-car", usedFact: "corolla-used-price", usedYear: 2023 },
  { id: "civic", name: "Honda Civic", seg: "compact-car", usedFact: "civic-used-price", usedYear: 2023 },
  { id: "elantra", name: "Hyundai Elantra", seg: "compact-car", usedFact: "elantra-used-price", usedYear: 2023 },
  { id: "rav4", name: "Toyota RAV4 Hybrid", seg: "compact-suv", usedFact: "rav4-hybrid-used-price", usedYear: 2023 },
  { id: "crv", name: "Honda CR-V", seg: "compact-suv", usedFact: "crv-used-price", usedYear: 2023 },
  { id: "cx5", name: "Mazda CX-5", seg: "compact-suv", usedFact: "cx5-used-price", usedYear: 2023 },
  { id: "equinox-ev", name: "Chevrolet Equinox EV", seg: "ev", usedFact: "equinox-ev-used-price", usedYear: 2024 },
  { id: "model-3", name: "Tesla Model 3", seg: "ev", usedFact: "model-3-used-price", usedYear: 2023 },
  { id: "ioniq-5", name: "Hyundai Ioniq 5", seg: "ev", usedFact: "ioniq-5-used-price", usedYear: 2023 },
];

/** A car you could actually buy: a model, new or used. Used ids end in "-used". */
export type Version = { id: string; model: CarModel; used: boolean; name: string };

export const VERSIONS: Version[] = MODELS.flatMap((m) => [
  { id: m.id, model: m, used: false, name: m.name },
  { id: `${m.id}-used`, model: m, used: true, name: `${m.name} (${m.usedYear}, used)` },
]);

const SEGMENT_NAME: Record<Segment, string> = {
  "compact-car": "compact car",
  "compact-suv": "compact SUV",
  ev: "electric car",
};

/** Cheaper segments to fall back to, nearest first. */
const CHEAPER: Record<Segment, Segment[]> = {
  ev: ["compact-suv", "compact-car"],
  "compact-suv": ["compact-car"],
  "compact-car": [],
};

export const BUDGET_CAP: Record<string, number> = {
  under20: 20_000,
  "20to30": 30_000,
  "30to40": 40_000,
  over40: Infinity,
  unsure: Infinity,
};

export function segmentFor(ctx: Ctx): Segment {
  const kind = ctx.answer("kind");
  return kind === "electric" ? "ev" : kind === "room" ? "compact-suv" : "compact-car";
}

/** Listed price: new = MSRP plus destination (when sourced); used = CarGurus' average asking price. */
function listed(v: Version): { value: number; factIds: string[]; note: string } {
  if (v.used) return { value: fact(v.model.usedFact), factIds: [v.model.usedFact], note: "average used asking price" };
  const msrp = fact(`${v.model.id}-msrp`);
  const dest = maybeFact(`${v.model.id}-destination`);
  return dest !== undefined
    ? { value: msrp + dest, factIds: [`${v.model.id}-msrp`, `${v.model.id}-destination`], note: "with destination" }
    : { value: msrp, factIds: [`${v.model.id}-msrp`], note: "before destination" };
}

function priceOf(v: Version, ctx: Ctx) {
  const entered = ctx.price(v.id);
  return entered !== undefined ? { value: entered, factIds: [] as string[], note: "your price" } : listed(v);
}

function fuelPerYear(m: CarModel, miles: number) {
  if (m.seg === "ev") {
    const kwh = (miles * fact("epa-kwh-per-gallon-equivalent")) / fact(`${m.id}-mpge`);
    return { value: kwh * fact("electricity-price"), factIds: [`${m.id}-mpge`, "epa-kwh-per-gallon-equivalent", "electricity-price"] };
  }
  return { value: (miles / fact(`${m.id}-mpg`)) * fact("gas-price"), factIds: [`${m.id}-mpg`, "gas-price"] };
}

const budgetLabel = (cap: number) => usd(cap);

/**
 * The shortlist: versions in your segment and condition that fit your budget. If fewer than two fit,
 * fall back plainly: first used versions (if you asked for new), then the nearest cheaper segment.
 * Never includes anything over budget.
 */
export function shortlist(ctx: Ctx): { versions: Version[]; seg: Segment; notice?: string; empty?: string } {
  const want = segmentFor(ctx);
  const cond = ctx.answer("new-used");
  const cap = BUDGET_CAP[ctx.answer("budget")];
  const fits = (v: Version) => priceOf(v, ctx).value <= cap;
  const pick = (seg: Segment, used: boolean | "either") =>
    VERSIONS.filter((v) => v.model.seg === seg && (used === "either" || v.used === used) && fits(v));
  const condition: boolean | "either" = cond === "new" ? false : cond === "used" ? true : "either";

  let versions = pick(want, condition);
  if (versions.length >= 2) return { versions, seg: want };

  if (condition === false) {
    versions = pick(want, true);
    if (versions.length >= 2) {
      return {
        versions,
        seg: want,
        notice: `No new ${SEGMENT_NAME[want]} we track fits under ${budgetLabel(cap)}, so these are used ones that do.`,
      };
    }
  }
  for (const seg of CHEAPER[want]) {
    for (const used of condition === false ? [false, true] : [condition]) {
      versions = pick(seg, used);
      if (versions.length >= 2) {
        return {
          versions,
          seg,
          notice:
            condition === false && used === true
              ? `No new car we track fits under ${budgetLabel(cap)}, so these are used ${SEGMENT_NAME[seg]}s that do.`
              : `No ${SEGMENT_NAME[want]} we track fits under ${budgetLabel(cap)}, so these are the nearest cheaper ${SEGMENT_NAME[seg]}s that do.`,
        };
      }
    }
  }
  return {
    versions: [],
    seg: want,
    empty: `Nothing we track fits under ${budgetLabel(cap)}. The cheapest is a used Hyundai Elantra at about ${usd(fact("elantra-used-price"))}. Try a higher budget, or enter a price you've been quoted.`,
  };
}

function model(ctx: Ctx): StepModel {
  const { versions, seg, notice, empty } = shortlist(ctx);
  const miles = milesFor(ctx);
  const insurance = fact(`seg-${seg}-insurance`);
  const maintenance = fact(`seg-${seg}-maintenance`);
  const segFacts = [`seg-${seg}-insurance`, `seg-${seg}-maintenance`];
  const anyUsed = versions.some((v) => v.used);
  const per = seg === "ev" ? "charging" : "gas";

  const rows = versions.map((v) => {
    const price = priceOf(v, ctx);
    const fuel = fuelPerYear(v.model, miles);
    const total = price.value + YEARS * (fuel.value + insurance + maintenance);
    return { v, price, fuel, total };
  });
  const priceR = amountsToRatings(Object.fromEntries(rows.map((r) => [r.v.id, r.price.value])));
  const totalR = amountsToRatings(Object.fromEntries(rows.map((r) => [r.v.id, r.total])));
  const lowest = (key: "price" | "total") =>
    Math.min(...rows.map((r) => (key === "price" ? r.price.value : r.total)));

  return {
    notice,
    empty,
    options: versions.map((v) => ({ id: v.id, name: v.name })),
    criteria: [
      // Gas or charging is counted once, inside the 5-year total, so small fuel gaps aren't double-counted.
      { id: "price", name: "Price today", weight: 1 }, // budget is a hard filter, so the 5-year total leads
      { id: "total", name: `Total cost over ${YEARS} years`, weight: 5 },
    ],
    cells: Object.fromEntries(
      rows.map((r) => [
        r.v.id,
        {
          price: {
            rating: priceR[r.v.id],
            why:
              r.price.value === lowest("price")
                ? `It has the lowest price here: ${usd(r.price.value)} (${r.price.note}).`
                : `It costs ${usd(r.price.value)} (${r.price.note}).`,
            factIds: r.price.factIds,
          },
          total: {
            rating: totalR[r.v.id],
            why:
              r.total === lowest("total")
                ? `It's the cheapest here over ${YEARS} years: about ${usd(r.total)} with ${per}, insurance and upkeep.`
                : `About ${usd(r.total)} over ${YEARS} years with ${per}, insurance and upkeep.`,
            factIds: [...r.price.factIds, ...r.fuel.factIds, ...segFacts, ...(r.v.used ? ["aaa-repair-budget-monthly"] : [])],
          },
        },
      ]),
    ),
    numbers: [
      ...rows.map((r) => ({
        id: `${r.v.id}-total`,
        label: `${r.v.name}, ${YEARS}-year cost`,
        value: Math.round(r.total),
        unit: "usd" as const,
        formula: `${usd(r.price.value)} price + ${YEARS} × (${usd(r.fuel.value)} ${per} + ${usd(insurance)} insurance + ${usd(maintenance)} maintenance)`,
        factIds: [...r.price.factIds, ...r.fuel.factIds, ...segFacts],
      })),
      ...(anyUsed
        ? [
            {
              id: "used-upkeep",
              label: "Upkeep on a used car",
              value: fact("aaa-repair-budget-monthly"),
              unit: "usd/month" as const,
              formula:
                "Used cars use the same AAA insurance and maintenance averages as new ones. AAA says to budget more for an older car, so treat used totals as a floor.",
              factIds: ["aaa-repair-budget-monthly"],
            },
          ]
        : []),
      {
        id: "dep-3",
        label: "Value a typical car has lost after 3 years",
        value: fact("dep-pct-year-3"),
        unit: "percent" as const,
        formula:
          "KBB's depreciation curve, for context. A 3-year-old car has already taken this loss; a new one is about to. The 5-year cost above is what you pay out, before you sell.",
        factIds: ["dep-pct-year-3"],
      },
    ],
  };
}

/** The price step 4 should use: the version chosen here (or the price the user entered). */
export function chosenModelPrice(ctx: Ctx): Price | undefined {
  const v = VERSIONS.find((x) => x.id === ctx.choice("which"));
  if (!v) return undefined;
  const p = priceOf(v, ctx);
  return { value: p.value, label: `${v.name}, ${p.note}`, factIds: p.factIds };
}

/** True when the car chosen in step 3 is used (steps 4 and 5 adapt to it). */
export function choseUsed(ctx: Ctx): boolean {
  return VERSIONS.find((x) => x.id === ctx.choice("which"))?.used ?? ctx.answer("new-used") === "used";
}

const AGAINST: Record<string, { text: string; factIds: string[] }> = {
  corolla: { text: "The Elantra lists for less with the same 35 mpg.", factIds: ["elantra-msrp", "corolla-msrp", "corolla-mpg", "elantra-mpg"] },
  civic: { text: "It's the priciest of the three compacts, for just 1 mpg more than the Corolla.", factIds: ["civic-msrp", "corolla-msrp", "elantra-msrp", "civic-mpg", "corolla-mpg"] },
  elantra: { text: "Its price comes from a third-party listing, not Hyundai, so confirm it with a dealer.", factIds: ["elantra-msrp"] },
  rav4: { text: "It lists highest of the three SUVs, and it's hybrid-only, so there's no cheaper gas version.", factIds: ["rav4-msrp", "crv-msrp", "cx5-msrp", "rav4-hybrid-only"] },
  crv: { text: "At 30 mpg it burns noticeably more gas than the 43-mpg RAV4 Hybrid.", factIds: ["crv-mpg", "rav4-mpg"] },
  cx5: { text: "It has the worst fuel economy of the three SUVs: 26 mpg, against 30 and 43.", factIds: ["cx5-mpg", "crv-mpg", "rav4-mpg"] },
  "equinox-ev": { text: "It's the least efficient of the three EVs at 108 MPGe, so charging costs more.", factIds: ["equinox-ev-mpge", "model-3-mpge", "ioniq-5-mpge"] },
  "model-3": { text: "It lists highest of the three EVs, and the federal EV credit has ended.", factIds: ["model-3-msrp", "ev-federal-credit"] },
  "ioniq-5": { text: "At 115 MPGe it's less efficient than the 139-MPGe Model 3, so charging costs more.", factIds: ["ioniq-5-mpge", "model-3-mpge"] },
};

const USED_AGAINST = {
  text: "It's already a few years old: less warranty left, and AAA says to budget more for an older car's upkeep.",
  factIds: ["aaa-repair-budget-monthly"],
};

export const which: StepSpec = {
  id: "which",
  built: true,
  n: 3,
  short: "Which",
  title: "Which car fits you?",
  goal: "Pick a car within your budget by what it costs over five years, not just the sticker.",
  allOptionIds: VERSIONS.map((v) => v.id),
  questions: [
    {
      id: "budget",
      prompt: "What's your budget, all in?",
      help: "We compare against listed prices before tax and fees, so leave some room.",
      answers: [
        { id: "under20", label: "Under $20,000", ifText: "your budget were under $20,000" },
        { id: "20to30", label: "$20,000 to $30,000", ifText: "your budget were $20,000 to $30,000" },
        { id: "30to40", label: "$30,000 to $40,000", ifText: "your budget were $30,000 to $40,000" },
        { id: "over40", label: "Over $40,000", ifText: "your budget were over $40,000" },
        { id: "unsure", label: "Not sure", ifText: "you had no set budget" },
      ],
      defaultAnswer: "unsure",
    },
    {
      id: "new-used",
      prompt: "New or used?",
      answers: [
        { id: "new", label: "New", ifText: "you wanted new" },
        { id: "used", label: "Used, about 3 years old", ifText: "you wanted a 3-year-old used car" },
        { id: "either", label: "Either", ifText: "new or used were fine" },
      ],
      defaultAnswer: "new",
    },
    {
      id: "kind",
      prompt: "What kind of car do you need?",
      answers: [
        { id: "small", label: "Small: mostly me, maybe one more", ifText: "a small car would do" },
        { id: "room", label: "Room for family or gear", ifText: "you needed room for family or gear" },
        { id: "electric", label: "Electric: I can charge at home", ifText: "you wanted electric and could charge at home" },
      ],
      defaultAnswer: "small",
    },
    {
      id: "miles",
      prompt: "About how many miles a year would you drive?",
      help: "The typical US driver drives about 12,000.",
      answers: [
        { id: "low", label: "Under 10,000", ifText: "you drove under 10,000 miles a year" },
        { id: "typical", label: "About 12,000", ifText: "you drove about 12,000 miles a year" },
        { id: "high", label: "15,000 or more", ifText: "you drove 15,000 or more miles a year" },
      ],
      defaultAnswer: "typical",
    },
  ],
  uses: [],
  needed: (ctx) => ctx.choice("whether") !== "nocar",
  model,
  optionBlurb: Object.fromEntries(VERSIONS.map((v) => [v.id, `Shortlist the ${v.name} and test-drive it against the runner-up.`])),
  nextStep: () => "Get written out-the-door quotes on this car and the runner-up. Next: how to pay.",
  priceInputs: (ctx) =>
    shortlist(ctx).versions.map((v) => ({ id: v.id, name: v.name, listed: listed(v).value, entered: ctx.price(v.id) })),
  against: (id) => (id.endsWith("-used") ? USED_AGAINST : AGAINST[id]),
  optionName: (id) => VERSIONS.find((v) => v.id === id)?.name,
  research,
};
