// Step 3: which car? Hard filters (budget, new/used, body, fuel, seats, AWD, towing) narrow ~22 models
// to a shortlist; your top two priorities set the weights. Only sourced data is scored:
// price, 5-year cost, fuel cost (EPA + EIA), reliability (RepairPal), safety (IIHS), space (maker specs),
// towing (maker specs). Comfort and fun to drive can't be scored; the verdict says to test-drive.

import type { Ctx, StepModel, StepSpec } from "../../../lib/engine/types.ts";
import { canChange, chipAnswers, rank } from "../../../lib/engine/engine.ts";
import { spreadRatings, usd } from "../../../lib/engine/math.ts";
import { research as base } from "../research/which.ts";
import { specs } from "../research/specs.ts";
import { fact, maybeFact } from "../facts.ts";
import { milesFor } from "./shared.ts";
import type { Price } from "./shared.ts";

const YEARS = 5;

export type Body = "sedan" | "hatchback" | "suv" | "truck" | "minivan";
export type Fuel = "gas" | "hybrid" | "ev";
/** AAA "Your Driving Costs" category used for insurance and maintenance averages. */
type Segment = "compact-car" | "midsize-sedan" | "compact-suv" | "midsize-suv" | "pickup" | "ev" | "minivan";

type CarModel = {
  id: string;
  name: string;
  body: Body;
  fuel: Fuel;
  seg: Segment;
  /** Fact id of the used price, or null when the ~3-year-old version differs too much (e.g. a new powertrain). */
  usedFact: string | null;
  usedYear: number;
};

const m = (id: string, name: string, body: Body, fuel: Fuel, seg: Segment, usedYear = 2023, usedFact: string | null = `${id}-used-price`): CarModel => ({
  id,
  name,
  body,
  fuel,
  seg,
  usedFact,
  usedYear,
});

export const MODELS: CarModel[] = [
  m("corolla", "Toyota Corolla", "sedan", "gas", "compact-car"),
  m("civic", "Honda Civic", "sedan", "gas", "compact-car"),
  m("elantra", "Hyundai Elantra", "sedan", "gas", "compact-car"),
  m("camry", "Toyota Camry Hybrid", "sedan", "hybrid", "midsize-sedan", 2023, null), // hybrid-only since 2025
  m("accord", "Honda Accord", "sedan", "gas", "midsize-sedan"),
  m("model-3", "Tesla Model 3", "sedan", "ev", "ev"),
  m("prius", "Toyota Prius", "hatchback", "hybrid", "compact-car"),
  m("mazda3-hatch", "Mazda3 Hatchback", "hatchback", "gas", "compact-car"),
  m("civic-hatch", "Honda Civic Hatchback", "hatchback", "gas", "compact-car"),
  m("rav4", "Toyota RAV4 Hybrid", "suv", "hybrid", "compact-suv", 2023, "rav4-hybrid-used-price"),
  m("crv", "Honda CR-V", "suv", "gas", "compact-suv"),
  m("cx5", "Mazda CX-5", "suv", "gas", "compact-suv"),
  m("forester", "Subaru Forester", "suv", "gas", "compact-suv"),
  m("tucson", "Hyundai Tucson", "suv", "gas", "compact-suv"),
  m("telluride", "Kia Telluride", "suv", "gas", "midsize-suv"),
  m("pilot", "Honda Pilot", "suv", "gas", "midsize-suv"),
  m("equinox-ev", "Chevrolet Equinox EV", "suv", "ev", "ev", 2024),
  m("ioniq-5", "Hyundai Ioniq 5", "suv", "ev", "ev"),
  m("model-y", "Tesla Model Y", "suv", "ev", "ev"),
  m("maverick", "Ford Maverick Hybrid", "truck", "hybrid", "pickup"),
  m("tacoma", "Toyota Tacoma", "truck", "gas", "pickup"),
  m("f150", "Ford F-150", "truck", "gas", "pickup"),
  m("odyssey", "Honda Odyssey", "minivan", "gas", "minivan"),
  m("sienna", "Toyota Sienna", "minivan", "hybrid", "minivan"),
  m("carnival", "Kia Carnival", "minivan", "gas", "minivan"),
];

/** A car you could buy: a model, new or used. Used ids end in "-used". */
export type Version = { id: string; model: CarModel; used: boolean; name: string };

export const VERSIONS: Version[] = MODELS.flatMap((x) => [
  { id: x.id, model: x, used: false, name: x.name },
  ...(x.usedFact ? [{ id: `${x.id}-used`, model: x, used: true, name: `${x.name} (${x.usedYear}, used)` }] : []),
]);

export const BUDGET_CAP: Record<string, number> = {
  under20: 20_000,
  "20to30": 30_000,
  "30to40": 40_000,
  over40: Infinity,
  unsure: Infinity,
};

// ---------- data access (every number is a fact; a missing fact is a gap, never a guess) ----------

const has = (id: string) => maybeFact(id) !== undefined;

function listed(v: Version): { value: number; factIds: string[]; note: string } | undefined {
  if (v.used) {
    const p = v.model.usedFact ? maybeFact(v.model.usedFact) : undefined;
    return p === undefined ? undefined : { value: p, factIds: [v.model.usedFact!], note: "average used asking price" };
  }
  const msrp = maybeFact(`${v.model.id}-msrp`);
  if (msrp === undefined) return undefined;
  const dest = maybeFact(`${v.model.id}-destination`);
  return dest !== undefined
    ? { value: msrp + dest, factIds: [`${v.model.id}-msrp`, `${v.model.id}-destination`], note: "with destination" }
    : { value: msrp, factIds: [`${v.model.id}-msrp`], note: "before destination" };
}

function priceOf(v: Version, ctx: Ctx) {
  const entered = ctx.price(v.id);
  return entered !== undefined ? { value: entered, factIds: [] as string[], note: "your price" } : listed(v);
}

function fuelPerYear(x: CarModel, miles: number) {
  if (x.fuel === "ev") {
    const mpge = maybeFact(`${x.id}-mpge`);
    if (mpge === undefined) return undefined;
    const kwh = (miles * fact("epa-kwh-per-gallon-equivalent")) / mpge;
    return { value: kwh * fact("electricity-price"), factIds: [`${x.id}-mpge`, "epa-kwh-per-gallon-equivalent", "electricity-price"] };
  }
  const mpg = maybeFact(`${x.id}-mpg`);
  if (mpg === undefined) return undefined;
  return { value: (miles / mpg) * fact("gas-price"), factIds: [`${x.id}-mpg`, "gas-price"] };
}

/** AAA insurance + maintenance per year for the model's category, if AAA publishes one. */
function upkeep(x: CarModel) {
  const ins = maybeFact(`seg-${x.seg}-insurance`);
  const mnt = maybeFact(`seg-${x.seg}-maintenance`);
  return ins !== undefined && mnt !== undefined
    ? { value: ins + mnt, factIds: [`seg-${x.seg}-insurance`, `seg-${x.seg}-maintenance`] }
    : undefined;
}

// ---------- answers ----------

const NEEDS = [
  { id: "seats6", label: "6 or more seats" },
  { id: "awd", label: "AWD for snow" },
  { id: "tow", label: "Towing or hauling" },
];

const NEED_SHORT: Record<string, string> = { seats6: "6+ seats", awd: "AWD", tow: "towing" };

export const PRIORITIES = [
  { id: "cost", label: "Lowest total cost" },
  { id: "reliability", label: "Reliability" },
  { id: "safety", label: "Safety" },
  { id: "space", label: "Space and practicality" },
  { id: "efficiency", label: "Fuel efficiency" },
  { id: "comfort", label: "Comfort and features" },
  { id: "fun", label: "Fun to drive" },
];

const UNSCORABLE = new Set(["comfort", "fun"]);

/** Needs that apply: a chip hidden for the current body style (e.g. towing on a sedan) is ignored. */
function needs(ctx: Ctx): Set<string> {
  const a = ctx.answer("needs");
  const hidden = hiddenNeeds(ctx);
  return new Set(a === "none" ? [] : a.split("+").filter((c) => !hidden.includes(c)));
}

/** Towing only for trucks and SUVs; seat count only where body styles differ in seats. */
function hiddenNeeds(ctx: Ctx): string[] {
  const body = ctx.answer("body");
  const out: string[] = [];
  if (body !== "truck" && body !== "suv") out.push("tow");
  if (body === "sedan" || body === "hatchback" || body === "minivan") out.push("seats6");
  return out;
}

export function priorities(ctx: Ctx): string[] {
  return ctx.answer("priorities").split("+");
}

/** Does this version pass every hard filter? (budget is checked separately so fallbacks can explain it) */
function passesFilters(v: Version, ctx: Ctx): boolean {
  const body = ctx.answer("body");
  const fuel = ctx.answer("fuel");
  const n = needs(ctx);
  if (body !== "any" && v.model.body !== body) return false;
  if (fuel !== "any" && v.model.fuel !== fuel) return false;
  // Unknown data never passes a hard filter.
  if (n.has("seats6") && !((maybeFact(`${v.model.id}-seats`) ?? 0) >= 6)) return false;
  if (n.has("awd") && maybeFact(`${v.model.id}-awd`) !== 1) return false;
  if (n.has("tow") && !((maybeFact(`${v.model.id}-tow`) ?? 0) > 0)) return false;
  return listed(v) !== undefined && fuelPerYear(v.model, 12000) !== undefined;
}

const fitsBudget = (v: Version, ctx: Ctx) => (priceOf(v, ctx)?.value ?? Infinity) <= BUDGET_CAP[ctx.answer("budget")];

/**
 * The shortlist: every version that passes all hard filters and the budget. Nothing over budget and
 * nothing failing a filter is ever included. If no new car fits, used ones are offered, and said so.
 */
export function shortlist(ctx: Ctx): { versions: Version[]; notice?: string; empty?: string } {
  const cond = ctx.answer("new-used");
  const wantUsed = (v: Version) => (cond === "new" ? !v.used : cond === "used" ? v.used : true);
  const ok = VERSIONS.filter((v) => passesFilters(v, ctx) && fitsBudget(v, ctx));
  const preferred = ok.filter(wantUsed);
  if (preferred.length > 0) return { versions: preferred };
  const cap = BUDGET_CAP[ctx.answer("budget")];
  if (cond === "new" && ok.some((v) => v.used)) {
    return { versions: ok.filter((v) => v.used), notice: `No new car we track fits everything under ${usd(cap)}, so these are used ones that do.` };
  }
  // Nothing fits: say which single answer is in the way, and what dropping it would give.
  const relax: [string, Ctx][] = [
    ["your budget", ctx.with("budget", "unsure")],
    ...[...needs(ctx)].map((c) => [NEED_SHORT[c], ctx.with("needs", [...needs(ctx)].filter((x) => x !== c).join("+") || "none")] as [string, Ctx]),
    ["the fuel type", ctx.with("fuel", "any")],
    ["the body style", ctx.with("body", "any")],
  ];
  for (const [label, alt] of relax) {
    const n = VERSIONS.filter((v) => passesFilters(v, alt) && fitsBudget(v, alt) && wantUsed(v)).length;
    if (n > 0) {
      const extra =
        label === NEED_SHORT.awd
          ? " On the cars we track, AWD on the base trim is standard only on a few SUVs; elsewhere it's a paid option."
          : "";
      return { versions: [], empty: `Nothing we track fits everything you asked for. Without ${label}, ${n} would.${extra}` };
    }
  }
  return { versions: [], empty: `Nothing we track fits everything you asked for under ${usd(cap)}. Try changing a couple of answers.` };
}

// ---------- scoring ----------

const IIHS_RATING: Record<number, number> = { 2: 5, 1: 4, 0: 2 };
const IIHS_NAME: Record<number, string> = { 2: "an IIHS Top Safety Pick+", 1: "an IIHS Top Safety Pick", 0: "no 2026 IIHS award" };

type Row = {
  v: Version;
  price: { value: number; factIds: string[]; note: string };
  fuel: { value: number; factIds: string[] };
  up?: { value: number; factIds: string[] };
};

const MAX_SHOWN = 6;

/** Scores the whole shortlist, then keeps the best MAX_SHOWN so the verdict and "show my work" stay readable. */
function model(ctx: Ctx): StepModel {
  const full = scoreAll(ctx, shortlist(ctx).versions);
  if (full.options.length <= MAX_SHOWN) return full;
  const keep = new Set(rank(full).slice(0, MAX_SHOWN).map((r) => r.optionId));
  return scoreAll(ctx, shortlist(ctx).versions.filter((v) => keep.has(v.id)), full.options.length);
}

function scoreAll(ctx: Ctx, versions: Version[], outOf?: number): StepModel {
  const list = { ...shortlist(ctx), versions };
  const miles = milesFor(ctx);
  const top = priorities(ctx);
  const n = needs(ctx);
  const rows: Row[] = list.versions.map((v) => ({
    v,
    price: priceOf(v, ctx)!,
    fuel: fuelPerYear(v.model, miles)!,
    up: upkeep(v.model),
  }));
  const allUpkeep = rows.every((r) => r.up);
  const total = (r: Row) => r.price.value + YEARS * (r.fuel.value + (allUpkeep ? r.up!.value : 0));
  const ids = rows.map((r) => r.v.id);
  const by = <T,>(f: (r: Row) => T) => Object.fromEntries(rows.map((r) => [r.v.id, f(r)]));
  const notes: string[] = [];
  if (list.notice) notes.push(list.notice);
  if (outOf) notes.push(`${outOf} cars fit; these are your best ${versions.length}.`);

  // Weight: your two priorities 5 each, every other scored criterion 2, sticker price 1 (budget is a hard filter).
  const weightOf = (id: string) => (top.includes(id) ? 5 : 2);
  type Crit = { id: string; name: string; weight: number; cells: Record<string, { rating: number; why: string; factIds: string[] }> };
  const crits: Crit[] = [];
  const lowest = (vals: Record<string, number>) => Math.min(...Object.values(vals));

  const prices = by((r) => r.price.value);
  const pR = spreadRatings(prices);
  crits.push({
    id: "price",
    name: "Price today",
    weight: 1,
    cells: by((r) => ({
      rating: pR[r.v.id],
      why: r.price.value === lowest(prices) ? `Lowest price here: ${usd(r.price.value)} (${r.price.note}).` : `${usd(r.price.value)} (${r.price.note}).`,
      factIds: r.price.factIds,
    })),
  });

  const totals = by(total);
  const tR = spreadRatings(totals);
  crits.push({
    id: "cost",
    name: `Total cost over ${YEARS} years`,
    weight: weightOf("cost"),
    cells: by((r) => ({
      rating: tR[r.v.id],
      why: `${totals[r.v.id] === lowest(totals) ? "Cheapest here over 5 years" : "Over 5 years"}: about ${usd(totals[r.v.id])}${allUpkeep ? " with fuel, insurance and upkeep" : " in price and fuel"}.`,
      factIds: [...r.price.factIds, ...r.fuel.factIds, ...(allUpkeep ? r.up!.factIds : [])],
    })),
  });
  if (!allUpkeep && rows.length) notes.push("AAA publishes no insurance and upkeep averages for minivans, so 5-year cost here is price plus fuel only.");

  const fuels = by((r) => r.fuel.value);
  const fR = spreadRatings(fuels);
  crits.push({
    id: "efficiency",
    name: "Fuel efficiency",
    weight: weightOf("efficiency"),
    cells: by((r) => {
      const ev = r.v.model.fuel === "ev";
      const eff = maybeFact(`${r.v.model.id}-${ev ? "mpge" : "mpg"}`)!;
      return {
        rating: fR[r.v.id],
        why: `${eff} ${ev ? "MPGe" : "mpg"} (EPA): about ${usd(r.fuel.value)} a year in ${ev ? "charging" : "gas"} at ${miles.toLocaleString("en-US")} miles.`,
        factIds: r.fuel.factIds,
      };
    }),
  });

  const scoreIf = (id: string, name: string, factOf: (x: CarModel) => string, rate: (val: number, all: Record<string, number>) => number, why: (val: number, r: Row) => string, weight = weightOf(id)) => {
    if (!rows.length) return;
    if (!rows.every((r) => has(factOf(r.v.model)))) {
      if (top.includes(id)) notes.push(`${name} isn't scored: we don't have a sourced rating for every car here.`);
      return;
    }
    const vals = by((r) => maybeFact(factOf(r.v.model))!);
    crits.push({
      id,
      name,
      weight,
      cells: by((r) => ({ rating: rate(vals[r.v.id], vals), why: why(vals[r.v.id], r), factIds: [factOf(r.v.model)] })),
    });
  };

  scoreIf(
    "reliability",
    "Reliability",
    (x) => `${x.id}-reliability`,
    (val) => Math.max(1, Math.min(5, val)),
    (val) => `RepairPal rates its reliability ${val} out of 5.`,
  );
  scoreIf(
    "safety",
    "Safety",
    (x) => `${x.id}-iihs`,
    (val) => IIHS_RATING[val] ?? 2,
    (val) => (val > 0 ? `It's ${IIHS_NAME[val]} for 2026.` : "It has no 2026 IIHS award."),
  );
  // Space: cargo volume when every car has it; for an all-truck shortlist, payload.
  const allTrucks = rows.length > 0 && rows.every((r) => r.v.model.body === "truck");
  scoreIf(
    "space",
    allTrucks ? "Payload" : "Space and practicality",
    (x) => (allTrucks ? `${x.id}-payload` : `${x.id}-cargo`),
    (val, all) => spreadRatings(all, false)[Object.keys(all).find((k) => all[k] === val)!],
    (val, r) =>
      allTrucks
        ? `Carries up to ${val.toLocaleString("en-US")} lbs of payload.`
        : `${val} cubic feet of cargo space, ${maybeFact(`${r.v.model.id}-seats`) ?? "?"} seats.`,
  );
  if (n.has("tow")) {
    scoreIf(
      "tow",
      "Towing capacity",
      (x) => `${x.id}-tow`,
      (val, all) => spreadRatings(all, false)[Object.keys(all).find((k) => all[k] === val)!],
      (val) => `Tows up to ${val.toLocaleString("en-US")} lbs.`,
      5,
    );
  }
  const unscored = top.filter((p) => UNSCORABLE.has(p));
  if (unscored.length) {
    notes.push(
      `${unscored.map((p) => PRIORITIES.find((x) => x.id === p)!.label).join(" and ")} can't be scored from data. Test-drive your top two.`,
    );
  }

  const anyUsed = rows.some((r) => r.v.used);
  return {
    notice: notes.join(" ") || undefined,
    empty: list.empty,
    options: rows.map((r) => ({ id: r.v.id, name: r.v.name })),
    criteria: crits.map((c) => ({ id: c.id, name: c.name, weight: c.weight })),
    cells: Object.fromEntries(ids.map((id) => [id, Object.fromEntries(crits.map((c) => [c.id, c.cells[id]]))])),
    numbers: [
      ...rows.map((r) => ({
        id: `${r.v.id}-total`,
        label: `${r.v.name}, ${YEARS}-year cost`,
        value: Math.round(total(r)),
        unit: "usd" as const,
        formula: `${usd(r.price.value)} price + ${YEARS} × (${usd(r.fuel.value)} ${r.v.model.fuel === "ev" ? "charging" : "gas"}${allUpkeep ? ` + ${usd(r.up!.value)} AAA insurance and maintenance` : ""})`,
        factIds: [...r.price.factIds, ...r.fuel.factIds, ...(allUpkeep ? r.up!.factIds : [])],
      })),
      {
        id: "weights",
        label: `Your priorities: ${top.map((p) => PRIORITIES.find((x) => x.id === p)!.label.toLowerCase()).join(" and ")}`,
        value: 5,
        unit: "count" as const,
        formula: "Your two priorities count 5 each, every other scored factor 2, sticker price 1 (your budget is already a hard limit). Amounts score 5 for the best car here, down to 1 for one 25% worse or more. Comfort, fun to drive and color are never scored.",
        factIds: [],
      },
      ...(anyUsed
        ? [
            {
              id: "used-note",
              label: "Used cars",
              value: fact("dep-pct-year-3"),
              unit: "percent" as const,
              formula:
                "A typical car has lost this share of its value by year 3 (KBB). Used cars use the current model's EPA rating and AAA's new-car upkeep averages, so treat their totals as a floor.",
              factIds: ["dep-pct-year-3", "aaa-repair-budget-monthly"],
            },
          ]
        : []),
    ],
  };
}

/** The price step 4 should use: the version chosen here (or the price the user entered). */
export function chosenModelPrice(ctx: Ctx): Price | undefined {
  const v = VERSIONS.find((x) => x.id === ctx.choice("which"));
  const p = v && priceOf(v, ctx);
  return v && p ? { value: p.value, label: `${v.name}, ${p.note}`, factIds: p.factIds } : undefined;
}

/** True when the car chosen in step 3 is used (steps 4 and 5 adapt to it). */
export function choseUsed(ctx: Ctx): boolean {
  return VERSIONS.find((x) => x.id === ctx.choice("which"))?.used ?? ctx.answer("new-used") === "used";
}

/** The strongest honest case against a car: its weakest scored point on this shortlist, with the number. */
function against(id: string, ctx: Ctx): { text: string; factIds: string[] } {
  const mdl = model(ctx);
  const cells = mdl.cells[id];
  if (!cells) {
    const v = VERSIONS.find((x) => x.id === id);
    return v?.used
      ? { text: "It's a few years old: less warranty left, and AAA says to budget more for an older car's upkeep.", factIds: ["aaa-repair-budget-monthly"] }
      : { text: "Compare it against the runner-up on a test drive before you commit.", factIds: [] };
  }
  const worst = mdl.criteria
    .filter((c) => c.id !== "price")
    .map((c) => ({ c, gap: c.weight * (Math.max(...mdl.options.map((o) => mdl.cells[o.id][c.id].rating)) - cells[c.id].rating) }))
    .sort((a, b) => b.gap - a.gap)[0];
  if (!worst || worst.gap <= 0) {
    return { text: "It leads on everything we can score, but comfort and how it drives are for a test drive to judge.", factIds: [] };
  }
  return { text: `Its weakest point here is ${worst.c.name.toLowerCase()}. ${cells[worst.c.id].why}`.slice(0, 140), factIds: cells[worst.c.id].factIds };
}

const BODY_ANSWERS = [
  { id: "sedan", label: "Sedan", ifText: "you wanted a sedan" },
  { id: "hatchback", label: "Hatchback", ifText: "you wanted a hatchback" },
  { id: "suv", label: "SUV or crossover", ifText: "you wanted an SUV or crossover" },
  { id: "truck", label: "Truck", ifText: "you wanted a truck" },
  { id: "minivan", label: "Minivan", ifText: "you wanted a minivan" },
  { id: "any", label: "No preference", ifText: "body style didn't matter" },
];

export const which: StepSpec = {
  id: "which",
  built: true,
  n: 3,
  short: "Which",
  title: "Which car fits you?",
  goal: "Find the car that fits your needs and budget, ranked by what matters most to you.",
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
      id: "body",
      prompt: "What kind of car?",
      answers: BODY_ANSWERS,
      defaultAnswer: "any",
    },
    {
      id: "fuel",
      prompt: "Gas, hybrid or electric?",
      help: "Electric only makes sense if you can charge at home.",
      answers: [
        { id: "gas", label: "Gas", ifText: "you wanted gas" },
        { id: "hybrid", label: "Hybrid", ifText: "you wanted a hybrid" },
        { id: "ev", label: "Electric", ifText: "you wanted electric" },
        { id: "any", label: "No preference", ifText: "fuel type didn't matter" },
      ],
      defaultAnswer: "any",
      askIf: (ctx) => canChange(which, "fuel", ctx),
    },
    {
      id: "needs",
      prompt: "Do you need any of these?",
      chips: {
        options: NEEDS,
        hidden: hiddenNeeds,
      },
      answers: chipAnswers(NEEDS, undefined, (labels) => (labels.length ? `you needed ${labels.join(" and ").toLowerCase()}` : "you needed none of these")),
      defaultAnswer: "none",
      askIf: (ctx) => canChange(which, "needs", ctx),
    },
    {
      id: "priorities",
      prompt: "What matters most to you? Pick two.",
      help: "These two count most in the comparison.",
      chips: { options: PRIORITIES, pick: 2 },
      answers: chipAnswers(PRIORITIES, 2, (labels) => `${labels.join(" and ").toLowerCase()} mattered most`),
      defaultAnswer: "cost+reliability",
      // Always asked: the verdict is explained in these terms.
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
      askIf: (ctx) => canChange(which, "miles", ctx),
    },
  ],
  uses: [],
  needed: (ctx) => ctx.choice("whether") !== "nocar",
  model,
  optionBlurb: Object.fromEntries(VERSIONS.map((v) => [v.id, `Shortlist the ${v.name}, then test-drive it against the runner-up.`])),
  nextStep: () => "Test-drive this car and the runner-up, and get written out-the-door quotes on both. Next: how to pay.",
  // Price boxes for the top three only: the main lever, without a wall of inputs.
  priceInputs: (ctx) => {
    const mdl = model(ctx);
    if (!mdl.options.length) return [];
    return rank(mdl)
      .slice(0, 3)
      .map((r) => VERSIONS.find((v) => v.id === r.optionId)!)
      .map((v) => ({ id: v.id, name: v.name, listed: listed(v)!.value, entered: ctx.price(v.id) }));
  },
  against,
  optionName: (id) => VERSIONS.find((v) => v.id === id)?.name,
  research: { step: "which", facts: [...base.facts, ...specs.facts], dissent: base.dissent },
};
