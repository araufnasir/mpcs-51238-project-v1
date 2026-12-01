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

/**
 * A car you could buy. Tiers: "new"; "used" (about 3 years old, ids end in "-used"); "budget" (older used
 * cars under $10k, ids "b-<model>-<year>", one per sourced model year).
 */
export type Version = { id: string; model: CarModel; used: boolean; tier: "new" | "used" | "budget"; year?: number; name: string };

/** Older used models for the under-$10k tier. Their model years come from the sourced price facts. */
export const BUDGET_MODELS: CarModel[] = [
  m("corolla", "Toyota Corolla", "sedan", "gas", "compact-car"),
  m("civic", "Honda Civic", "sedan", "gas", "compact-car"),
  m("camry", "Toyota Camry", "sedan", "gas", "midsize-sedan"),
  m("accord", "Honda Accord", "sedan", "gas", "midsize-sedan"),
  m("elantra", "Hyundai Elantra", "sedan", "gas", "compact-car"),
  m("mazda3", "Mazda3", "sedan", "gas", "compact-car"),
  m("prius", "Toyota Prius", "hatchback", "hybrid", "compact-car"),
  m("fit", "Honda Fit", "hatchback", "gas", "compact-car"),
  m("impreza", "Subaru Impreza", "sedan", "gas", "compact-car"),
  m("forester", "Subaru Forester", "suv", "gas", "compact-suv"),
  m("outback", "Subaru Outback", "suv", "gas", "compact-suv"),
  m("crv", "Honda CR-V", "suv", "gas", "compact-suv"),
  m("rav4", "Toyota RAV4", "suv", "gas", "compact-suv"),
];

function budgetVersions(): Version[] {
  const out: Version[] = [];
  for (const f of specs.facts) {
    const hit = f.id.match(/^b-([a-z0-9-]+?)-(\d{4})-price$/);
    const bm = hit && BUDGET_MODELS.find((x) => x.id === hit[1]);
    if (!hit || !bm) continue;
    const year = Number(hit[2]);
    out.push({ id: `b-${bm.id}-${year}`, model: bm, used: true, tier: "budget", year, name: `${bm.name} (${year}, used)` });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export const VERSIONS: Version[] = [
  ...MODELS.flatMap((x) => [
    { id: x.id, model: x, used: false, tier: "new" as const, name: x.name },
    ...(x.usedFact ? [{ id: `${x.id}-used`, model: x, used: true, tier: "used" as const, year: x.usedYear, name: `${x.name} (${x.usedYear}, used)` }] : []),
  ]),
  ...budgetVersions(),
];

/** Lowest listed price of any new car we track (for the "used only" explanation). */
function cheapestNew(): number {
  return Math.min(...VERSIONS.filter((v) => v.tier === "new").map((v) => listed(v)?.value ?? Infinity));
}

/** Fact id for a version's spec: budget-tier cars have their own per-year facts. */
function fid(v: Version, key: string): string {
  if (v.tier !== "budget") return `${v.model.id}-${key}`;
  if (["mpg", "mpge", "nhtsa", "complaints", "recalls", "price", "mileage"].includes(key)) return `b-${v.model.id}-${v.year}-${key}`;
  if (key === "reliability") return `${v.model.id}-reliability`;
  return `b-${v.model.id}-${key}`;
}

/**
 * Repair reserve held back from the budget for any used car (our assumption, labelled in the app):
 * older cars need early repairs, e.g. CarMD's $554 average check-engine fix and AAA's $103/month upkeep.
 */
export const REPAIR_RESERVE = 1000;
export const RESERVE_FACTS = ["carmd-check-engine-repair-2025", "aaa-repair-budget-monthly"];

const PLURAL_BASE: Record<Body, string> = { sedan: "sedan", hatchback: "hatchback", suv: "SUV", truck: "truck", minivan: "minivan" };

export const BUDGET_CAP: Record<string, number> = {
  under5: 5_000,
  "5to10": 10_000,
  "10to20": 20_000,
  "20to30": 30_000,
  over30: Infinity,
  unsure: Infinity,
};

/** Under $10k means used only: no new car we track comes close. */
export const usedOnly = (ctx: Ctx) => BUDGET_CAP[ctx.answer("budget")] <= 10_000;
/** The older-car tier is offered up to $20k. */
const budgetTier = (ctx: Ctx) => BUDGET_CAP[ctx.answer("budget")] <= 20_000;

// ---------- data access (every number is a fact; a missing fact is a gap, never a guess) ----------

const has = (id: string) => maybeFact(id) !== undefined;

function listed(v: Version): { value: number; factIds: string[]; note: string } | undefined {
  if (v.tier === "budget") {
    const p = maybeFact(fid(v, "price"));
    return p === undefined ? undefined : { value: p, factIds: [fid(v, "price")], note: "average used asking price" };
  }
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

const awdWord = (v: Version) => (v.model.body === "truck" ? "4WD" : "AWD");

/** How a version meets "AWD for snow": standard, a paid option (costed if sourced), or not at all. */
export function awdStatus(v: Version): { kind: "standard" } | { kind: "option"; cost?: number; factIds: string[] } | { kind: "none" } {
  if (maybeFact(fid(v, "awd")) === 1) return { kind: "standard" };
  if (v.tier !== "budget" && maybeFact(`${v.model.id}-awd-option`) === 1) {
    // The option price is for a new car; used listings mix AWD and non-AWD, so it isn't priced for them.
    const cost = v.tier === "new" ? maybeFact(`${v.model.id}-awd-cost`) : undefined;
    return { kind: "option", cost, factIds: [`${v.model.id}-awd-option`, ...(cost !== undefined ? [`${v.model.id}-awd-cost`] : [])] };
  }
  return { kind: "none" };
}

function priceOf(v: Version, ctx: Ctx) {
  const entered = ctx.price(v.id);
  const base = entered !== undefined ? { value: entered, factIds: [] as string[], note: "your price" } : listed(v);
  if (!base || !needs(ctx).has("awd")) return base;
  const awd = awdStatus(v);
  if (awd.kind !== "option") return base;
  return awd.cost !== undefined
    ? { value: base.value + awd.cost, factIds: [...base.factIds, ...awd.factIds], note: `${base.note}; ${awdWord(v)} is an option, +${usd(awd.cost)}` }
    : { value: base.value, factIds: [...base.factIds, ...awd.factIds], note: `${base.note}; ${awdWord(v)} available, price not verified` };
}

function fuelPerYear(v: Version, miles: number) {
  if (v.model.fuel === "ev") {
    const mpge = maybeFact(fid(v, "mpge"));
    if (mpge === undefined) return undefined;
    const kwh = (miles * fact("epa-kwh-per-gallon-equivalent")) / mpge;
    return { value: kwh * fact("electricity-price"), factIds: [fid(v, "mpge"), "epa-kwh-per-gallon-equivalent", "electricity-price"] };
  }
  const mpg = maybeFact(fid(v, "mpg"));
  if (mpg === undefined) return undefined;
  return { value: (miles / mpg) * fact("gas-price"), factIds: [fid(v, "mpg"), "gas-price"] };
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

/**
 * Needs always apply once chosen, even if a later body-style change would no longer offer that chip:
 * a hard filter never disappears silently. If it then matches nothing, the fix says "Drop ...".
 */
function needs(ctx: Ctx): Set<string> {
  const a = ctx.answer("needs");
  return new Set(a === "none" ? [] : a.split("+"));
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
  if (n.has("seats6") && !((maybeFact(fid(v, "seats")) ?? 0) >= 6)) return false;
  if (n.has("awd") && awdStatus(v).kind === "none") return false;
  if (n.has("tow") && !((maybeFact(fid(v, "tow")) ?? 0) > 0)) return false;
  if (v.tier === "budget" && !budgetTier(ctx)) return false;
  return listed(v) !== undefined && fuelPerYear(v, 12000) !== undefined;
}

/** Price plus, for any used car, the repair reserve must fit the budget. */
export const spendFor = (v: Version, ctx: Ctx) => (priceOf(v, ctx)?.value ?? Infinity) + (v.used ? REPAIR_RESERVE : 0);
const fitsBudget = (v: Version, ctx: Ctx) => spendFor(v, ctx) <= BUDGET_CAP[ctx.answer("budget")];

/**
 * The shortlist: every version that passes all hard filters and the budget. Nothing over budget and
 * nothing failing a filter is ever included. If no new car fits, used ones are offered, and said so.
 */
export function shortlist(ctx: Ctx): { versions: Version[]; notice?: string; empty?: string } {
  const cond = usedOnly(ctx) ? "used" : ctx.answer("new-used");
  const wantUsed = (v: Version) => (cond === "new" ? !v.used : cond === "used" ? v.used : true);
  const ok = VERSIONS.filter((v) => passesFilters(v, ctx) && fitsBudget(v, ctx));
  const preferred = ok.filter(wantUsed);
  if (preferred.length > 0) return { versions: preferred };
  const cap = BUDGET_CAP[ctx.answer("budget")];
  if (cond === "new" && ok.some((v) => v.used)) {
    return { versions: ok.filter((v) => v.used), notice: `No new car we track fits everything under ${usd(cap)}, so these are used ones that do.` };
  }
  // Nothing fits. The verdict screen shows which answers are in the way (engine `blockers`).
  return { versions: [], empty: `Nothing we track fits everything you asked for under ${usd(cap)}.` };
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
  if (full.options.length <= MAX_SHOWN) return { ...full, count: full.options.length };
  const keep = new Set(rank(full).slice(0, MAX_SHOWN).map((r) => r.optionId));
  return { ...scoreAll(ctx, shortlist(ctx).versions.filter((v) => keep.has(v.id)), full.options.length), count: full.options.length };
}

function scoreAll(ctx: Ctx, versions: Version[], outOf?: number): StepModel {
  const list = { ...shortlist(ctx), versions };
  const miles = milesFor(ctx);
  const top = priorities(ctx);
  const n = needs(ctx);
  const rows: Row[] = list.versions.map((v) => ({
    v,
    price: priceOf(v, ctx)!,
    fuel: fuelPerYear(v, miles)!,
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
  type Crit = {
    id: string;
    name: string;
    weight: number;
    better: string;
    cells: Record<string, { rating: number; why: string; value: string; factIds: string[] }>;
  };
  const crits: Crit[] = [];
  const lowest = (vals: Record<string, number>) => Math.min(...Object.values(vals));

  const prices = by((r) => r.price.value);
  const pR = spreadRatings(prices);
  crits.push({
    id: "price",
    name: "Price today",
    weight: 1,
    better: "Lower price",
    cells: by((r) => ({
      rating: pR[r.v.id],
      value: usd(r.price.value),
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
    better: `Lower ${YEARS}-year cost`,
    cells: by((r) => ({
      rating: tR[r.v.id],
      value: `about ${usd(totals[r.v.id])} ${allUpkeep ? "with fuel, insurance and upkeep" : "in price and fuel"}`,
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
    better: "Better fuel efficiency",
    cells: by((r) => {
      const ev = r.v.model.fuel === "ev";
      const eff = maybeFact(fid(r.v, ev ? "mpge" : "mpg"))!;
      return {
        rating: fR[r.v.id],
        value: `${eff} ${ev ? "MPGe" : "mpg"}, about ${usd(r.fuel.value)} a year in ${ev ? "charging" : "gas"}`,
        why: `${eff} ${ev ? "MPGe" : "mpg"} (EPA): about ${usd(r.fuel.value)} a year in ${ev ? "charging" : "gas"} at ${miles.toLocaleString("en-US")} miles.`,
        factIds: r.fuel.factIds,
      };
    }),
  });

  const scoreIf = (
    id: string,
    name: string,
    factOf: (v: Version) => string | undefined,
    rate: (val: number, all: Record<string, number>) => number,
    why: (val: number, r: Row) => string,
    better: string,
    value: (val: number, r: Row) => string,
    weight = weightOf(id),
  ): boolean => {
    if (!rows.length) return false;
    const missing = rows.filter((r) => { const f = factOf(r.v); return !f || !has(f); });
    if (missing.length) {
      if (top.includes(id) && id !== "safety") {
        const names = missing.map((r) => r.v.name);
        notes.push(`${name} isn't scored: no sourced rating for the ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]}.`);
      }
      return false;
    }
    const vals = by((r) => maybeFact(factOf(r.v)!)!);
    crits.push({
      id,
      name,
      weight,
      better,
      cells: by((r) => ({
        rating: rate(vals[r.v.id], vals),
        why: why(vals[r.v.id], r),
        value: value(vals[r.v.id], r),
        factIds: [factOf(r.v)!],
      })),
    });
    return true;
  };

  scoreIf(
    "reliability",
    "Reliability",
    (v) => fid(v, "reliability"),
    (val) => Math.max(1, Math.min(5, val)),
    (val) => `RepairPal rates its reliability ${val} out of 5.`,
    "More reliable",
    (val) => `RepairPal ${val} out of 5`,
  );
  // Safety: IIHS awards for current cars, NHTSA stars for older ones; never mixed in one comparison.
  const iihs = scoreIf(
    "safety",
    "Safety",
    (v) => (v.tier === "budget" ? undefined : fid(v, "iihs")),
    (val) => IIHS_RATING[val] ?? 2,
    (val) => (val > 0 ? `It's ${IIHS_NAME[val]} for 2026.` : "It has no 2026 IIHS award."),
    "Safer",
    (val) => (val > 0 ? `${IIHS_NAME[val].replace(/^an /, "")} for 2026` : "no 2026 IIHS award"),
  );
  const nhtsa =
    !iihs &&
    scoreIf(
      "safety",
      "Safety",
      (v) => (v.tier === "budget" ? fid(v, "nhtsa") : undefined),
      (val) => Math.max(1, Math.min(5, val)),
      (val) => `NHTSA gives it ${val} out of 5 stars overall.`,
      "Safer",
      (val) => `NHTSA ${val} out of 5 stars`,
    );
  if (!iihs && !nhtsa && top.includes("safety") && rows.length) {
    notes.push("Safety isn't scored: these cars are rated by different programs (IIHS for current cars, NHTSA for older ones), or some have no rating.");
  }
  // Space: cargo volume when every car has it; for an all-truck shortlist, payload.
  const allTrucks = rows.length > 0 && rows.every((r) => r.v.model.body === "truck");
  scoreIf(
    "space",
    allTrucks ? "Payload" : "Space and practicality",
    (v) => fid(v, allTrucks ? "payload" : "cargo"),
    (val, all) => spreadRatings(all, false)[Object.keys(all).find((k) => all[k] === val)!],
    (val, r) =>
      allTrucks
        ? `Carries up to ${val.toLocaleString("en-US")} lbs of payload.`
        : `${val} cubic feet of cargo space, ${maybeFact(fid(r.v, "seats")) ?? "?"} seats.`,
    allTrucks ? "More payload" : "More space",
    (val, r) =>
      allTrucks
        ? `up to ${val.toLocaleString("en-US")} lbs`
        : `${val} cubic feet of cargo, ${maybeFact(fid(r.v, "seats")) ?? "?"} seats`,
  );
  if (n.has("tow")) {
    scoreIf(
      "tow",
      "Towing capacity",
      (v) => fid(v, "tow"),
      (val, all) => spreadRatings(all, false)[Object.keys(all).find((k) => all[k] === val)!],
      (val) => `Tows up to ${val.toLocaleString("en-US")} lbs.`,
      "Higher towing capacity",
      (val) => `up to ${val.toLocaleString("en-US")} lbs`,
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
    criteria: crits.map((c) => ({ id: c.id, name: c.name, weight: c.weight, better: c.better })),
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
              id: "reserve",
              label: "Repair reserve held back from your budget",
              value: REPAIR_RESERVE,
              unit: "usd" as const,
              formula:
                "Our assumption, not a quote: used cars often need early repairs (CarMD's average check-engine fix was $554 in 2025; AAA suggests budgeting $103 a month for upkeep). No used car is shown above your budget minus this.",
              factIds: RESERVE_FACTS,
            },
            ...rows
              .filter((r) => r.v.tier === "budget" && has(fid(r.v, "complaints")) && has(fid(r.v, "recalls")))
              .map((r) => ({
                id: `${r.v.id}-problems`,
                label: `${r.v.name}: NHTSA complaints and recalls`,
                value: maybeFact(fid(r.v, "complaints"))!,
                unit: "count" as const,
                formula: `${maybeFact(fid(r.v, "complaints"))} owner complaints and ${maybeFact(fid(r.v, "recalls"))} recalls on file with NHTSA for this model year. Check the VIN for open recalls.`,
                factIds: [fid(r.v, "complaints"), fid(r.v, "recalls")],
              })),
          ]
        : []),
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
  const v0 = VERSIONS.find((x) => x.id === id);
  if (v0?.tier === "budget" && has(fid(v0, "complaints")) && has(fid(v0, "recalls"))) {
    return {
      text: `NHTSA has ${maybeFact(fid(v0, "complaints"))} owner complaints and ${maybeFact(fid(v0, "recalls"))} recalls on file for this model year.`,
      factIds: [fid(v0, "complaints"), fid(v0, "recalls")],
    };
  }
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
      short: "budget",
      ordered: true,
      prompt: "What's your budget, all in?",
      help: "We compare against listed prices before tax and fees, so leave some room.",
      answers: [
        { id: "under5", label: "Under $5,000", ifText: "your budget were under $5,000" },
        { id: "5to10", label: "$5,000 to $10,000", ifText: "your budget were $5,000 to $10,000" },
        { id: "10to20", label: "$10,000 to $20,000", ifText: "your budget were $10,000 to $20,000" },
        { id: "20to30", label: "$20,000 to $30,000", ifText: "your budget were $20,000 to $30,000" },
        { id: "over30", label: "Over $30,000", ifText: "your budget were over $30,000" },
        { id: "unsure", label: "Not sure", ifText: "you had no set budget" },
      ],
      defaultAnswer: "unsure",
    },
    {
      id: "new-used",
      short: "new or used",
      prompt: "New or used?",
      answers: [
        { id: "new", label: "New", ifText: "you wanted new" },
        { id: "used", label: "Used, about 3 years old", ifText: "you wanted a 3-year-old used car" },
        { id: "either", label: "Either", ifText: "new or used were fine" },
      ],
      defaultAnswer: "new",
      // Under $10k it's used only, so don't ask (the next screen says why).
      askIf: (ctx) => !usedOnly(ctx),
    },
    {
      id: "body",
      short: "body style",
      prompt: "What kind of car?",
      note: (ctx) =>
        usedOnly(ctx)
          ? `Under $10,000 means used: the cheapest new car we track lists at ${usd(cheapestNew())}, so we skipped new or used.`
          : undefined,
      answers: BODY_ANSWERS,
      defaultAnswer: "any",
    },
    {
      id: "fuel",
      short: "fuel",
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
      short: "needs",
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
      short: "priorities",
      prompt: "What matters most to you? Pick two.",
      help: "These two count most in the comparison.",
      chips: { options: PRIORITIES, pick: 2 },
      answers: chipAnswers(PRIORITIES, 2, (labels) => `${labels.join(" and ").toLowerCase()} mattered most`),
      defaultAnswer: "cost+reliability",
      // Always asked: the verdict is explained in these terms.
    },
    {
      id: "miles",
      short: "miles",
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
  describeCount: (n, ctx) => {
    const body = ctx.answer("body") as Body | "any";
    const noun = body === "any" ? "car" : PLURAL_BASE[body];
    return `${n} ${noun}${n === 1 ? "" : "s"}`;
  },
  research: { step: "which", facts: [...base.facts, ...specs.facts], dissent: base.dissent },
};

// ---------- pasted listings (private sale) ----------

/** Words that identify each model in a pasted listing. */
export const LISTING_PATTERNS: Record<string, RegExp> = {
  corolla: /\bcorolla\b/i,
  civic: /\bcivic\b/i,
  camry: /\bcamry\b/i,
  accord: /\baccord\b/i,
  elantra: /\belantra\b/i,
  mazda3: /\bmazda ?3\b/i,
  prius: /\bprius\b/i,
  fit: /\bhonda fit\b/i,
  impreza: /\bimpreza\b/i,
  forester: /\bforester\b/i,
  outback: /\boutback\b/i,
  crv: /\bcr-?v\b/i,
  rav4: /\brav ?4\b/i,
  cx5: /\bcx-?5\b/i,
  tucson: /\btucson\b/i,
  odyssey: /\bodyssey\b/i,
  sienna: /\bsienna\b/i,
  tacoma: /\btacoma\b/i,
  f150: /\bf-?150\b/i,
};

/** The sourced average asking price for a model and year, if we have one (else the listing gets flags only). */
export function listingAverage(modelId: string, year: number): { value: number; label: string; factIds: string[] } | undefined {
  const v = VERSIONS.find((x) => x.used && x.model.id === modelId && x.year === year);
  const p = v && listed(v);
  return v && p ? { value: p.value, label: `${v.name}: CarGurus average asking price`, factIds: p.factIds } : undefined;
}

export function modelName(modelId: string): string | undefined {
  return [...MODELS, ...BUDGET_MODELS].find((x) => x.id === modelId)?.name;
}

/**
 * What owning a version costs, from the same sourced inputs step 3 scores with: the price (with the
 * AWD/4WD option if needed), fuel at your mileage, AAA insurance and upkeep, and the repair reserve.
 */
export function ownership(id: string, ctx: Ctx) {
  const v = VERSIONS.find((x) => x.id === id);
  if (!v) return undefined;
  const price = priceOf(v, ctx);
  const fuel = fuelPerYear(v, milesFor(ctx));
  if (!price || !fuel) return undefined;
  const entered = ctx.price(v.id);
  const base = entered !== undefined ? entered : listed(v)!.value;
  const awd = needs(ctx).has("awd") ? awdStatus(v) : undefined;
  const up = upkeep(v.model);
  return {
    name: v.name,
    used: v.used,
    tier: v.tier,
    price: price.value,
    basePrice: base,
    priceNote: price.note,
    priceFactIds: price.factIds,
    awd: awd?.kind === "option" ? { word: awdWord(v), cost: awd.cost } : undefined,
    fuelPerYear: fuel.value,
    fuelFactIds: fuel.factIds,
    upkeepPerYear: up?.value,
    upkeepFactIds: up?.factIds ?? [],
    reserve: v.used ? REPAIR_RESERVE : 0,
    miles: milesFor(ctx),
  };
}

// ---------- certified pre-owned eligibility ----------

/** The calendar year the app's data describes (facts are as of late 2026). */
export const DATA_YEAR = 2026;

const MAKE: Record<string, string> = {
  corolla: "toyota", camry: "toyota", prius: "toyota", rav4: "toyota", tacoma: "toyota", sienna: "toyota",
  civic: "honda", "civic-hatch": "honda", accord: "honda", fit: "honda", crv: "honda", pilot: "honda", odyssey: "honda",
  elantra: "hyundai", tucson: "hyundai", "ioniq-5": "hyundai",
  mazda3: "mazda", "mazda3-hatch": "mazda", cx5: "mazda",
  impreza: "subaru", forester: "subaru", outback: "subaru",
  telluride: "kia", carnival: "kia",
  maverick: "ford", f150: "ford",
  "equinox-ev": "chevrolet",
  "model-3": "tesla", "model-y": "tesla",
};
const MAKE_NAME: Record<string, string> = {
  toyota: "Toyota", honda: "Honda", hyundai: "Hyundai", mazda: "Mazda", subaru: "Subaru",
  kia: "Kia", ford: "Ford", chevrolet: "Chevrolet", tesla: "Tesla",
};

/** Makers whose official limit is "less than N years" rather than "up to N years". */
const STRICT_AGE = new Set(["ford"]);

export function makeOf(modelId: string): string | undefined {
  return MAKE[modelId];
}

export type CpoCheck =
  | { eligible: true; make: string; factIds: string[] }
  | { eligible: false; reason: string; factIds: string[] };

/**
 * Can this used car be certified pre-owned? Uses the maker's sourced age and mileage limits and a
 * typical mileage for its age (KBB's 12,200 miles a year, an estimate). No sourced rules: not offered.
 */
export function cpoCheck(versionId: string | undefined): CpoCheck {
  const v = VERSIONS.find((x) => x.id === versionId);
  if (!v || !v.used || v.year === undefined) return { eligible: false, reason: "Certified pre-owned applies to used cars only.", factIds: [] };
  const make = makeOf(v.model.id);
  const name = make ? MAKE_NAME[make] : v.model.name;
  const maxYears = make ? maybeFact(`cpo-${make}-max-years`) : undefined;
  const maxMiles = make ? maybeFact(`cpo-${make}-max-miles`) : undefined;
  if (maxYears === undefined || maxMiles === undefined) {
    return { eligible: false, reason: `We couldn't verify ${name}'s certified pre-owned rules, so we don't offer it here.`, factIds: [] };
  }
  const age = DATA_YEAR - v.year;
  const miles = age * fact("kbb-miles-per-driver");
  const factIds = [`cpo-${make}-max-years`, `cpo-${make}-max-miles`, "kbb-miles-per-driver"];
  // Ford's page says "less than six years old"; Kia's says "up to 6 years old".
  const ageOk = STRICT_AGE.has(make!) ? age < maxYears : age <= maxYears;
  if (ageOk && miles <= maxMiles) return { eligible: true, make: make!, factIds };
  return {
    eligible: false,
    reason: `${name} certifies cars ${STRICT_AGE.has(make!) ? "under" : "up to"} ${maxYears} years and ${maxMiles.toLocaleString("en-US")} miles; a ${v.year} is about ${age} years old with roughly ${Math.round(miles).toLocaleString("en-US")} miles. An independent inspection is the way to check it.`,
    factIds,
  };
}
