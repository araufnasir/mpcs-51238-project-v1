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

/** The home box: an empty line starts the car journey; a car line starts it with that title; anything else isn't supported. */
export function routeLine(raw: unknown): Route {
  const line = String(raw ?? "").trim().slice(0, MAX_LINE);
  if (!line) return { ok: true, title: DEFAULT_LINE };
  return carChain.matches(line) ? { ok: true, title: line } : { ok: false, q: line };
}
