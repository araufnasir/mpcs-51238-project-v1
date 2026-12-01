// Validates a journey read from (or about to be written to) decisions.data.
// Only ids that exist in the chain spec survive, read via Object.hasOwn, and
// every object is built fresh, so keys like "__proto__" can't do anything.

import { allQuestions } from "./engine.ts";
import { inRange, LISTING_FLAGS, type ListingFacts } from "../listing.ts";
import { validateListingUrl } from "../outbound.ts";
import type { Chain, Journey, StepId } from "./types.ts";

const MAX_PRICE = 500_000;
export const MAX_REPLACED = 3;

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

export function isJourney(data: unknown): boolean {
  return isRecord(data) && data.chain === "car" && data.version === 2;
}

export function sanitizeJourney(chain: Chain, data: unknown): Journey {
  const out: Journey = { chain: "car", version: 2, answers: {}, choices: {}, prices: {} };
  if (!isRecord(data)) return out;

  const questions = allQuestions(chain);
  const answers = isRecord(data.answers) ? data.answers : {};
  for (const [qid, q] of questions) {
    if (!Object.hasOwn(answers, qid)) continue;
    const a = answers[qid];
    if (typeof a === "string" && q.answers.some((x) => x.id === a)) out.answers = { ...out.answers, [qid]: a };
  }

  const choices = isRecord(data.choices) ? data.choices : {};
  for (const step of chain.steps) {
    if (!Object.hasOwn(choices, step.id)) continue;
    const c = choices[step.id];
    if (typeof c === "string" && step.allOptionIds.includes(c)) out.choices = { ...out.choices, [step.id as StepId]: c };
  }

  const prices = isRecord(data.prices) ? data.prices : {};
  for (const id of chain.priceable) {
    if (!Object.hasOwn(prices, id)) continue;
    const p = prices[id];
    if (typeof p === "number" && Number.isFinite(p) && p > 0 && p <= MAX_PRICE) {
      out.prices = { ...out.prices, [id]: Math.round(p) };
    }
  }
  if (isRecord(data.listing)) {
    const l = data.listing;
    const listing: ListingFacts = {
      flags: Array.isArray(l.flags)
        ? [...new Set(l.flags.filter((f): f is ListingFacts["flags"][number] => LISTING_FLAGS.includes(f as never)))]
        : [],
    };
    const price = inRange(l.price, "price");
    const year = inRange(l.year, "year");
    const mileage = inRange(l.mileage, "mileage");
    if (price !== undefined) listing.price = price;
    if (year !== undefined) listing.year = year;
    if (mileage !== undefined) listing.mileage = mileage;
    if (typeof l.model === "string" && chain.listingModels.includes(l.model)) listing.model = l.model;
    out.listing = listing;
  }
  const listingUrl = validateListingUrl(data.listingUrl);
  if (listingUrl) out.listingUrl = listingUrl;

  // Previous picks: only real option ids for that step, never the current choice, no repeats, capped.
  if (isRecord(data.replaced)) {
    const replaced: NonNullable<Journey["replaced"]> = {};
    for (const step of chain.steps) {
      if (!Object.hasOwn(data.replaced, step.id)) continue;
      const list = data.replaced[step.id];
      if (!Array.isArray(list)) continue;
      const ids = [...new Set(list.filter((x): x is string => typeof x === "string" && step.allOptionIds.includes(x)))]
        .filter((x) => x !== out.choices[step.id as StepId])
        .slice(0, MAX_REPLACED);
      if (ids.length) replaced[step.id as StepId] = ids;
    }
    if (Object.keys(replaced).length) out.replaced = replaced;
  }
  if (data.waiting === true) out.waiting = true;
  return out;
}
