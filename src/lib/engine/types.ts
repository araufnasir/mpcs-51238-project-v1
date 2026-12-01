// Types for a hand-built decision chain. Content lives in src/content/<chain>/;
// the engine (engine.ts) turns a step spec + the user's answers into a verdict.

import type { StepId, StepResearch, Unit } from "../../content/types.ts";
import type { ListingFacts } from "../listing.ts";

export type { StepId };

/** What gets saved in decisions.data for a v2 journey. */
export type Journey = {
  chain: "car";
  version: 2;
  answers: Record<string, string>; // questionId -> answerId (question ids are unique across the chain)
  choices: Partial<Record<StepId, string>>; // stepId -> optionId the user went with
  prices: Record<string, number>; // modelId -> price the user entered (usd)
  /** Numbers extracted from a pasted private-sale listing. The pasted text itself is never stored. */
  listing?: ListingFacts;
  /** A listing URL the person found: https and on the outbound allowlist only. */
  listingUrl?: string;
  /** Earlier choices a step's current choice replaced, newest first (at most MAX_REPLACED), shown as "was: ...". */
  replaced?: Partial<Record<StepId, string[]>>;
  /** "Save for later": the plan is saved as it is and shown in My decisions as "Saved for later". */
  waiting?: true;
};

export type AnswerSpec = {
  id: string;
  label: string; // what the button says
  /** Completes "If ___, I'd recommend X instead." e.g. "you'd drive 4+ days a week" */
  ifText: string;
};

export type QuestionSpec = {
  id: string;
  prompt: string;
  /** Short name for buttons, e.g. "body style" ("Change body style"). */
  short?: string;
  /** Answers form a scale (e.g. budget bands): a fix suggests the nearest answer that works, not the loosest. */
  ordered?: boolean;
  /** One line shown above the prompt, e.g. why an earlier question was skipped. */
  note?: (ctx: Ctx) => string | undefined;
  help?: string;
  answers: AnswerSpec[];
  /** Used before the question is answered (for "show my work" and the content tests). Never shown as the user's answer. */
  defaultAnswer: string;
  /** Ask only when this returns true (e.g. depends on an earlier choice, or no answer could change the result). */
  askIf?: (ctx: Ctx) => boolean;
  /**
   * Pick-several question: one screen of chips. The stored answer is the chosen chip ids, sorted in chip
   * order and joined with "+", or "none". `answers` must list every allowed combination (see chipAnswers).
   */
  chips?: { options: { id: string; label: string }[]; pick?: number; hidden?: (ctx: Ctx) => string[] };
};

/** Read-only view of a journey that step code uses. Unanswered questions return their default. */
export type Ctx = {
  answer(questionId: string): string;
  answered(questionId: string): boolean;
  choice(step: StepId): string | undefined;
  price(modelId: string): number | undefined;
  /** The same view with one answer changed (used to test whether a question can matter). */
  with(questionId: string, answerId: string): Ctx;
};

export type Cell = {
  rating: number; // 1-5, may have one decimal when computed from an amount
  why: string; // plain sentence shown in arguments and "show my work"
  /** Just the value, for one-line comparisons, e.g. "about $37,507 in price and fuel". */
  value?: string;
  factIds: string[];
};

export type NumberLine = {
  id: string;
  label: string;
  value: number;
  unit: Unit;
  formula: string; // how the code computed it, in words
  factIds: string[];
};

export type StepModel = {
  options: { id: string; name: string }[];
  /** `better`: how a gain on this criterion reads in a comparison, e.g. "Lower 5-year cost". */
  criteria: { id: string; name: string; weight: number; better?: string }[];
  cells: Record<string, Record<string, Cell>>; // optionId -> criterionId -> cell
  numbers: NumberLine[];
  /** Plain note shown with the verdict, e.g. why the shortlist changed (budget fallbacks). */
  notice?: string;
  /** Set when no option is possible: shown instead of a verdict. */
  empty?: string;
  /** How many options matched before the list was trimmed for display. */
  count?: number;
};

export type ChecklistItem = { text: string; factIds: string[] };

export type StepSpec = {
  id: StepId;
  built: boolean; // false = placeholder, shown as "Coming next"
  n: number;
  short: string; // roadmap label, e.g. "Whether"
  title: string; // the question this step answers, e.g. "Should you get a car at all?"
  goal: string; // one line: what you'll have at the end of this step
  allOptionIds: string[]; // every option this step can ever show (used to validate saved choices)
  questions: QuestionSpec[]; // asked in this step, in order
  uses: string[]; // question ids from earlier steps this step depends on
  /** False when an earlier choice makes this step unnecessary (e.g. "no car"). */
  needed(ctx: Ctx): boolean;
  model(ctx: Ctx): StepModel;
  optionBlurb: Record<string, string>; // one line per option, shown with the recommendation
  nextStep(optionId: string, ctx: Ctx): string;
  /** Short case against each option for the verdict (1-2 sentences). The full dissent stays in research. */
  against(optionId: string, ctx: Ctx): { text: string; factIds: string[] };
  checklist?(optionId: string, ctx: Ctx): ChecklistItem[];
  /** When two answers pull in opposite directions: names them ("you need a car most days, but ..."). */
  conflict?(ctx: Ctx): string | undefined;
  /** A secondary way forward shown under the verdict, e.g. "Explore buying a car anyway" after "No car". */
  secondary?(leaderId: string): { label: string; optionId: string; next: StepId } | undefined;
  /** "3 trucks", "1 car": how a result count reads for this step under these answers. */
  describeCount?(n: number, ctx: Ctx): string;
  /** Name for any option id, even one not shown for the current answers. */
  optionName?(id: string): string | undefined;
  /** An earlier answer this step relies on, shown as "Using your Step n answer: X (change)". */
  usingNote?(ctx: Ctx): { label: string; fromStep: StepId; questionId: string } | undefined;
  /** Options whose price the user can override with the price they see. */
  priceInputs?(ctx: Ctx): { id: string; name: string; listed: number; entered?: number }[];
  research: StepResearch;
};

export type Chain = {
  id: "car";
  name: string;
  steps: StepSpec[];
  priceable: string[]; // model ids whose price the user may enter
  listingModels: string[]; // model ids a pasted listing can be matched to
  /** The single next action once every needed step is decided. */
  planNext(ctx: Ctx, choiceName: (step: StepId) => string | undefined): string;
  /** True if a one-line description belongs to this chain. */
  matches(line: string): boolean;
};
