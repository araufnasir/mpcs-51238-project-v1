// Researched content for a chain. Written by research subagents at authoring time,
// checked by a fact-checker, and stored as data. The app never calls a model.

export type StepId = "whether" | "when" | "which" | "pay" | "buy";

export type Unit =
  | "usd"
  | "usd/month"
  | "usd/year"
  | "usd/mile"
  | "usd/gallon"
  | "usd/kwh"
  | "percent"
  | "mpg"
  | "mpge"
  | "miles/year"
  | "minutes"
  | "months"
  | "count"
  | "cu-ft"
  | "lbs"
  | "rating";

export type FactStatus =
  | "unverified" // written by a researcher, not yet re-checked
  | "verified" // the fact-checker reopened the URL and found this value/claim on the page
  | "failed"; // the page couldn't be opened, or it doesn't support the claim

export type Fact = {
  id: string; // stable, kebab-case, e.g. "aaa-avg-annual-cost-new-car"
  // "fact": a published number or statement about the world.
  // "assumption": a sourced average we apply to the user (e.g. a national or segment average).
  kind: "fact" | "assumption";
  claim: string; // one plain-English sentence a user can read, including the number
  value?: number; // the number in the claim, if any (no ranges: use two facts or pick the stated midpoint and say so)
  unit?: Unit;
  source: string; // publisher and title, e.g. "AAA, Your Driving Costs 2025"
  url: string; // the exact page the number appears on
  asOf: string; // date the data describes or was published: "YYYY", "YYYY-MM" or "YYYY-MM-DD"
  status: FactStatus;
  checkedOn?: string; // "YYYY-MM-DD", set by the fact-checker
  checkNote?: string; // fact-checker's note: quote or location on the page, or why it failed
};

export type Dissent = {
  optionId: string;
  text: string; // the strongest honest case AGAINST this option, 1-2 sentences
  factIds: string[]; // facts in the same file that back it up
};

export type StepResearch = {
  step: StepId;
  facts: Fact[];
  dissent: Dissent[];
};
