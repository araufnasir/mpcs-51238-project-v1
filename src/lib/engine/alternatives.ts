// Ways out when the recommended car can't be found, and non-linear edits from the plan page.
// Plain functions over a journey, reused by the server actions and the tests. Everything here returns a
// journey that the caller saves through sanitizeJourney; nothing accepts an option or answer that the
// chain spec (and, for swaps, the current Step 3 result) doesn't offer.

import { difference, getStep, leaderOf, makeCtx, rank, verdict, widen, type Fix } from "./engine.ts";
import { MAX_REPLACED } from "./journey.ts";
import type { Chain, Journey, StepId, StepSpec } from "./types.ts";

const WHICH: StepId = "which";
const MAX_NEXT = 2;

const stepIndex = (chain: Chain, stepId: string) => chain.steps.findIndex((s) => s.id === stepId);
const ownerOf = (chain: Chain, qid: string) => chain.steps.find((s) => s.questions.some((q) => q.id === qid));

/** Record a new choice for a step; the one it replaces goes to the front of `replaced` ("was: ..."). */
export function recordChoice(journey: Journey, stepId: StepId, optionId: string): Journey {
  const prev = journey.choices[stepId];
  const old = journey.replaced?.[stepId] ?? [];
  const list = [...(prev && prev !== optionId ? [prev] : []), ...old].filter((x, i, a) => x !== optionId && a.indexOf(x) === i);
  const replaced = { ...journey.replaced, [stepId]: list.slice(0, MAX_REPLACED) };
  if (!list.length) delete replaced[stepId];
  const out: Journey = { ...journey, choices: { ...journey.choices, [stepId]: optionId }, replaced };
  if (!Object.keys(replaced).length) delete out.replaced;
  return out;
}

function dropChoice(journey: Journey, stepId: StepId): Journey {
  const choices = { ...journey.choices };
  delete choices[stepId];
  return { ...journey, choices };
}

/** Any change brings a parked plan back into play. */
function active(journey: Journey): Journey {
  const out = { ...journey };
  delete out.waiting;
  return out;
}

/**
 * Recompute saved choices from step `from` onward after `before` became `after`. A step follows its new
 * recommendation only where the person had taken the old one, or their choice is no longer offered;
 * a choice they made against the recommendation is kept. A step with no result loses its choice (it
 * reopens with the no-match fixes). Steps that aren't needed keep theirs, so nothing is lost.
 */
export function settle(chain: Chain, before: Journey, after: Journey, from: number): Journey {
  let out = after;
  const ctxBefore = makeCtx(chain, before);
  for (const step of chain.steps.slice(from)) {
    const prev = out.choices[step.id];
    if (!prev) continue;
    const ctx = makeCtx(chain, out);
    if (!step.needed(ctx)) continue;
    const model = step.model(ctx);
    if (model.options.length === 0) {
      out = dropChoice(out, step.id);
      continue;
    }
    const oldLeader = step.needed(ctxBefore) ? leaderOf(step, ctxBefore) : undefined;
    const offered = model.options.some((o) => o.id === prev);
    const next = prev === oldLeader || !offered ? rank(model)[0].optionId : prev;
    if (next !== prev) out = recordChoice(out, step.id, next);
  }
  return out;
}

/** Steps after the one being edited that a change would alter: a different saved choice, or no longer (or newly) needed. */
export function laterChanges(chain: Chain, before: Journey, after: Journey, editedStep: string): StepSpec[] {
  const i = stepIndex(chain, editedStep);
  const b = makeCtx(chain, before);
  const a = makeCtx(chain, after);
  return chain.steps
    .slice(i + 1)
    .filter((s) => before.choices[s.id] !== after.choices[s.id] || s.needed(b) !== s.needed(a));
}

/** One tap on an answer (also reopened from the plan page): save it and recompute this step and later ones. */
export function applyAnswer(chain: Chain, journey: Journey, qid: string, aid: string): Journey {
  const step = ownerOf(chain, qid);
  const after = active({ ...journey, answers: { ...journey.answers, [qid]: aid } });
  return step ? settle(chain, journey, after, stepIndex(chain, step.id)) : after;
}

/** Would this answer alter any later step's saved choice? Drives the "changes your later steps" note. */
export function answerChangesLater(chain: Chain, journey: Journey, qid: string, aid: string): boolean {
  const step = ownerOf(chain, qid);
  if (!step) return false;
  return laterChanges(chain, journey, applyAnswer(chain, journey, qid, aid), step.id).length > 0;
}

/** "Go with X" on a verdict: record it, then recompute the steps after it. */
export function applyChoice(chain: Chain, journey: Journey, stepId: StepId, optionId: string): Journey {
  const after = active(recordChoice(journey, stepId, optionId));
  return settle(chain, journey, after, stepIndex(chain, stepId) + 1);
}

export type NextBest = { optionId: string; name: string; line: string };

/** "Try the next best": the Step 3 runner-ups (up to two) and how each differs from the current pick. */
export function nextBest(chain: Chain, journey: Journey): NextBest[] {
  const step = getStep(chain, WHICH);
  const pick = journey.choices[WHICH];
  if (!step || !pick || journey.choices.whether !== "car") return [];
  const ctx = makeCtx(chain, journey);
  if (!step.needed(ctx) || step.model(ctx).options.length === 0) return [];
  const v = verdict(chain, step, journey);
  return v.ranked
    .filter((r) => r.optionId !== pick)
    .slice(0, MAX_NEXT)
    .map((r) => ({ optionId: r.optionId, name: r.name, line: difference(v.model, pick, r.optionId) }));
}

/**
 * Swap the Step 3 pick to one of the runner-ups shown, keep every answer, recompute Steps 4 and 5.
 * Returns null for anything that isn't one of those runner-ups (so never a car that fails a hard filter
 * or the budget: runner-ups come from the filtered shortlist).
 */
export function swapTo(chain: Chain, journey: Journey, optionId: string): Journey | null {
  if (!nextBest(chain, journey).some((n) => n.optionId === optionId)) return null;
  return applyChoice(chain, journey, WHICH, optionId);
}

/** "Widen the search": the smallest relaxations of the person's own Step 3 answers that add cars. */
export function widenFixes(chain: Chain, journey: Journey): Fix[] {
  const step = getStep(chain, WHICH);
  if (!step || !journey.choices[WHICH] || journey.choices.whether !== "car") return [];
  const ctx = makeCtx(chain, journey);
  return step.needed(ctx) ? widen(step, ctx) : [];
}

/**
 * "Relax this and see": apply answer changes for one step's own questions (each must be a real answer),
 * keep everything else, and recompute that step and the ones after it. Null if any change is invalid.
 */
export function applyRelax(chain: Chain, journey: Journey, stepId: string, changes: string[]): Journey | null {
  const step = getStep(chain, stepId);
  if (!step || changes.length === 0 || changes.length > 7) return null;
  let after = journey;
  for (const change of changes) {
    const [qid, aid] = change.split("=");
    const q = step.questions.find((x) => x.id === qid);
    if (!q || !q.answers.some((a) => a.id === aid)) return null;
    after = { ...after, answers: { ...after.answers, [qid]: aid } };
  }
  return settle(chain, journey, active(after), stepIndex(chain, step.id));
}

/** "Wait and keep this plan": nothing else changes. */
export function park(journey: Journey): Journey {
  return { ...journey, waiting: true };
}
