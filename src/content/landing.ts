// Landing page copy and routing, kept free of JSX and server-only imports so tests can check them.
// Honest about scope: one decision (getting a car) is built end to end; the others are listed as not built.

import { carChain } from "./car/chain.ts";

export const MAX_LINE = 200;
export const DEFAULT_LINE = "Should I get a car?";

export const HEADLINE = "Deciding on a car?";
export const INTRO =
  "Answer a few one-tap questions across five steps: whether, when, which, how to pay and how to buy. " +
  "You get a straight recommendation with sourced facts, the strongest case against it, and what would " +
  "change it. New and used cars, from under $10k up.";

export const PLACEHOLDER = "e.g. I need a reliable used car under $10k";

/** One-tap examples. Each starts the car journey with its text as the title (tested). */
export const CHIPS = ["Should I get a car?", "Lease or buy?", "Used car under $10k", "Is an EV worth it?"] as const;

export const UNSUPPORTED = {
  title: "Which Way covers cars right now. Other decisions are next.",
  action: "Start the car decision",
} as const;

/** The roadmap, in the chain's order (tested against carChain.steps). */
export const STEPS = [
  { id: "whether", name: "Whether", line: "Get a car, or go without one." },
  { id: "when", name: "When", line: "Now, within about 3 months, or wait." },
  { id: "which", name: "Which", line: "The car that fits your needs and budget." },
  { id: "pay", name: "Pay", line: "Cash, a loan, or a lease." },
  { id: "buy", name: "Buy", line: "Where to buy, plus your checklist." },
] as const;

/** Not built: shown as plain text, never links, buttons or sign-ups. */
export const COMING_NEXT = ["Job offer", "Rent or buy a home", "Debt or invest", "Grad school"] as const;
export const NOT_BUILT = "Not built yet";

export type Route = { ok: true; title: string } | { ok: false; q: string };

// Control characters (C0, DEL, C1, which includes tabs and newlines) become spaces.
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;
// Invisible and direction-changing characters are removed: zero-width, bidi embeddings, overrides and isolates, BOM.
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
// Half of a surrogate pair (not a real character; Postgres rejects it).
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

/**
 * The journey title as it will be stored: plain visible text on one line, at most MAX_LINE characters
 * (counted as whole characters, so an emoji is never cut in half).
 */
export function cleanLine(raw: unknown): string {
  const s = String(raw ?? "")
    .replace(LONE_SURROGATE, "")
    .replace(INVISIBLE, "")
    .replace(CONTROL, " ")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(s).slice(0, MAX_LINE).join("").trim();
}

/** The home box: an empty line starts the car journey; a car line starts it with that title; anything else isn't supported. */
export function routeLine(raw: unknown): Route {
  const line = cleanLine(raw);
  if (!line) return { ok: true, title: DEFAULT_LINE };
  return carChain.matches(line) ? { ok: true, title: line } : { ok: false, q: line };
}
