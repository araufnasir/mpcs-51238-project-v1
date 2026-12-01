// Step 3: which model? 5-year cost in code. Only price and fuel economy are model-specific;
// insurance and maintenance are AAA segment averages (assumptions), depreciation is shown for context.

import type { Ctx, StepModel, StepSpec } from "../../../lib/engine/types.ts";
import { amountsToRatings, usd } from "../../../lib/engine/math.ts";
import { research } from "../research/which.ts";
import { fact, maybeFact } from "../facts.ts";
import { milesFor } from "./whether.ts";
import type { Price } from "./shared.ts";

const YEARS = 5;

type Segment = "compact-car" | "compact-suv" | "ev";
type CarModel = { id: string; name: string; seg: Segment };

export const MODELS: CarModel[] = [
  { id: "corolla", name: "Toyota Corolla", seg: "compact-car" },
  { id: "civic", name: "Honda Civic", seg: "compact-car" },
  { id: "elantra", name: "Hyundai Elantra", seg: "compact-car" },
  { id: "rav4", name: "Toyota RAV4 Hybrid", seg: "compact-suv" },
  { id: "crv", name: "Honda CR-V", seg: "compact-suv" },
  { id: "cx5", name: "Mazda CX-5", seg: "compact-suv" },
  { id: "equinox-ev", name: "Chevrolet Equinox EV", seg: "ev" },
  { id: "model-3", name: "Tesla Model 3", seg: "ev" },
  { id: "ioniq-5", name: "Hyundai Ioniq 5", seg: "ev" },
];

const SEGMENT_NAME: Record<Segment, string> = {
  "compact-car": "compact cars",
  "compact-suv": "compact SUVs",
  ev: "electric cars",
};

export function segmentFor(ctx: Ctx): Segment {
  if (ctx.answer("charging") === "yes") return "ev";
  return ctx.answer("space") === "space" ? "compact-suv" : "compact-car";
}

/** Listed price: MSRP plus destination when we have a sourced destination fee. */
function listed(m: CarModel): { value: number; factIds: string[]; note: string } {
  const msrp = fact(`${m.id}-msrp`);
  const dest = maybeFact(`${m.id}-destination`);
  return dest !== undefined
    ? { value: msrp + dest, factIds: [`${m.id}-msrp`, `${m.id}-destination`], note: "MSRP plus destination" }
    : { value: msrp, factIds: [`${m.id}-msrp`], note: "MSRP; destination fee not published, so add it" };
}

function priceOf(m: CarModel, ctx: Ctx) {
  const entered = ctx.price(m.id);
  const l = listed(m);
  return entered !== undefined
    ? { value: entered, factIds: [] as string[], note: "the price you entered" }
    : l;
}

function fuelPerYear(m: CarModel, miles: number) {
  if (m.seg === "ev") {
    const kwh = (miles * fact("epa-kwh-per-gallon-equivalent")) / fact(`${m.id}-mpge`);
    return { value: kwh * fact("electricity-price"), factIds: [`${m.id}-mpge`, "epa-kwh-per-gallon-equivalent", "electricity-price"] };
  }
  return { value: (miles / fact(`${m.id}-mpg`)) * fact("gas-price"), factIds: [`${m.id}-mpg`, "gas-price"] };
}

function model(ctx: Ctx): StepModel {
  const seg = segmentFor(ctx);
  const miles = milesFor(ctx);
  const cars = MODELS.filter((m) => m.seg === seg);
  const insurance = fact(`seg-${seg}-insurance`);
  const maintenance = fact(`seg-${seg}-maintenance`);
  const segFacts = [`seg-${seg}-insurance`, `seg-${seg}-maintenance`];

  const rows = cars.map((m) => {
    const price = priceOf(m, ctx);
    const fuel = fuelPerYear(m, miles);
    const total = price.value + YEARS * (fuel.value + insurance + maintenance);
    return { m, price, fuel, total };
  });
  const priceR = amountsToRatings(Object.fromEntries(rows.map((r) => [r.m.id, r.price.value])));
  const totalR = amountsToRatings(Object.fromEntries(rows.map((r) => [r.m.id, r.total])));

  const per = seg === "ev" ? "charging" : "gas";

  return {
    options: cars.map((m) => ({ id: m.id, name: m.name })),
    criteria: [
      // Gas or charging is counted once, inside the 5-year total, so small fuel gaps aren't double-counted.
      { id: "price", name: "Price today", weight: 2 },
      { id: "total", name: `Total cost over ${YEARS} years`, weight: 5 },
    ],
    cells: Object.fromEntries(
      rows.map((r) => [
        r.m.id,
        {
          price: {
            rating: priceR[r.m.id],
            why:
              r.price.value === Math.min(...rows.map((x) => x.price.value))
                ? `It has the lowest price of the ${rows.length}: ${usd(r.price.value)} (${r.price.note}).`
                : `It costs ${usd(r.price.value)} (${r.price.note}).`,
            factIds: r.price.factIds,
          },
          total: {
            rating: totalR[r.m.id],
            why:
              r.total === Math.min(...rows.map((x) => x.total))
                ? `It's the cheapest of the ${rows.length} over ${YEARS} years: about ${usd(r.total)} with ${per}, insurance and upkeep.`
                : `About ${usd(r.total)} over ${YEARS} years with ${per}, insurance and upkeep.`,
            factIds: [...r.price.factIds, ...r.fuel.factIds, ...segFacts],
          },
        },
      ]),
    ),
    numbers: [
      ...rows.map((r) => ({
        id: `${r.m.id}-total`,
        label: `${r.m.name}, ${YEARS}-year cost`,
        value: Math.round(r.total),
        unit: "usd" as const,
        formula: `${usd(r.price.value)} price + ${YEARS} × (${usd(r.fuel.value)} ${per} + ${usd(insurance)} insurance + ${usd(maintenance)} maintenance)`,
        factIds: [...r.price.factIds, ...r.fuel.factIds, ...segFacts],
      })),
      {
        id: "depreciation",
        label: `Value lost per year, typical for ${SEGMENT_NAME[seg]}`,
        value: fact(`seg-${seg}-depreciation`),
        unit: "usd/year" as const,
        formula: "AAA segment average, for context: it's the same for every model here, so it doesn't change the ranking. The 5-year cost above is what you pay out, before you sell.",
        factIds: [`seg-${seg}-depreciation`],
      },
    ],
  };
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

/** The price step 4 should use: the model chosen here (or the price the user entered). */
export function chosenModelPrice(ctx: Ctx): Price | undefined {
  const id = ctx.choice("which");
  const m = MODELS.find((x) => x.id === id);
  if (!m) return undefined;
  const p = priceOf(m, ctx);
  return { value: p.value, label: `${m.name}, ${p.note}`, factIds: p.factIds };
}

export const which: StepSpec = {
  id: "which",
  built: true,
  n: 3,
  short: "Which",
  title: "Which car fits you?",
  goal: "Pick a model by what it costs over five years, not just the sticker.",
  allOptionIds: MODELS.map((m) => m.id),
  questions: [
    {
      id: "space",
      prompt: "Who rides with you, and what do you carry?",
      answers: [
        { id: "small", label: "Mostly me, maybe one more", ifText: "it were mostly just you and one passenger" },
        { id: "space", label: "Family, friends or lots of gear", ifText: "you needed room for family or gear" },
      ],
      defaultAnswer: "small",
    },
    {
      id: "charging",
      prompt: "Could you charge an electric car at home?",
      help: "A garage or driveway with an outlet.",
      answers: [
        { id: "yes", label: "Yes", ifText: "you could charge at home" },
        { id: "no", label: "No, or not sure", ifText: "you couldn't charge at home" },
      ],
      defaultAnswer: "no",
    },
  ],
  uses: ["miles"],
  needed: (ctx) => ctx.choice("whether") !== "nocar",
  model,
  optionBlurb: Object.fromEntries(
    MODELS.map((m) => [m.id, `Shortlist the ${m.name} and test-drive it against the runner-up.`]),
  ),
  nextStep: () => "Get written out-the-door quotes on this model and the runner-up. Next: how to pay.",
  priceInputs: (ctx) =>
    MODELS.filter((m) => m.seg === segmentFor(ctx)).map((m) => ({
      id: m.id,
      name: m.name,
      listed: listed(m).value,
      entered: ctx.price(m.id),
    })),
  against: (id) => AGAINST[id],
  research,
};
