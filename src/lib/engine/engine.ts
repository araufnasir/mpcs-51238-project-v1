// Turns a step spec + a journey into questions to ask and a verdict.
// Pure functions: no I/O, no model calls. Scoring is compare.ts.

import { CLOSE_CALL_POINTS, compare } from "../compare.ts";
import type { Fact } from "../../content/types.ts";
import type {
  AnswerSpec,
  Chain,
  Ctx,
  Journey,
  NumberLine,
  QuestionSpec,
  StepId,
  StepModel,
  StepSpec,
} from "./types.ts";

export function emptyJourney(): Journey {
  return { chain: "car", version: 2, answers: {}, choices: {}, prices: {} };
}

export function allQuestions(chain: Chain): Map<string, QuestionSpec> {
  const map = new Map<string, QuestionSpec>();
  for (const step of chain.steps) for (const q of step.questions) map.set(q.id, q);
  return map;
}

/** Read-only context for step code. Unanswered (or unknown) answers fall back to the question's default. */
export function makeCtx(chain: Chain, journey: Journey): Ctx {
  const questions = allQuestions(chain);
  const valid = (qid: string) => {
    const q = questions.get(qid);
    if (!q || !Object.hasOwn(journey.answers, qid)) return undefined;
    const a = journey.answers[qid];
    return q.answers.some((x) => x.id === a) ? a : undefined;
  };
  return {
    answer(qid) {
      const a = valid(qid);
      if (a) return a;
      const q = questions.get(qid);
      if (!q) throw new Error(`Unknown question: ${qid}`);
      return q.defaultAnswer;
    },
    answered: (qid) => valid(qid) !== undefined,
    choice: (step: StepId) =>
      Object.hasOwn(journey.choices, step) ? journey.choices[step] : undefined,
    price: (id) => (Object.hasOwn(journey.prices, id) ? journey.prices[id] : undefined),
    with: (qid, aid) => makeCtx(chain, { ...journey, answers: { ...journey.answers, [qid]: aid } }),
  };
}

export function getStep(chain: Chain, id: string): StepSpec | undefined {
  return chain.steps.find((s) => s.id === id);
}

/** Questions this step will ask, given earlier answers and choices (answered or not). */
export function stepQuestions(step: StepSpec, ctx: Ctx): QuestionSpec[] {
  return step.questions.filter((q) => !q.askIf || q.askIf(ctx));
}

export function nextQuestion(step: StepSpec, ctx: Ctx): QuestionSpec | undefined {
  return stepQuestions(step, ctx).find((q) => !ctx.answered(q.id));
}

/** Every fact in the chain, by id (steps may cite each other's facts). */
export function chainFacts(chain: Chain): Map<string, Fact> {
  const map = new Map<string, Fact>();
  for (const s of chain.steps) for (const f of s.research.facts) map.set(f.id, f);
  return map;
}

export function factsById(chain: Chain, ids: string[]): Fact[] {
  const all = chainFacts(chain);
  return ids.map((id) => all.get(id)).filter((f): f is Fact => f !== undefined);
}

/** Fact ids a step's model cites under one context (cells, numbers, dissent). */
export function citedFactIds(step: StepSpec, ctx: Ctx): string[] {
  const m = step.model(ctx);
  const ids = new Set<string>();
  for (const row of Object.values(m.cells)) for (const cell of Object.values(row)) cell.factIds.forEach((i) => ids.add(i));
  for (const n of m.numbers) n.factIds.forEach((i) => ids.add(i));
  for (const o of m.options) step.against(o.id, ctx).factIds.forEach((i) => ids.add(i));
  for (const d of step.research.dissent) d.factIds.forEach((i) => ids.add(i));
  return [...ids];
}

/**
 * A step ships only when it is built, all of its own facts are verified, and every fact it
 * cites (from any step) is verified. Unverified steps show "Coming next".
 */
export function isShipped(chain: Chain, step: StepSpec): boolean {
  if (!step.built || step.research.facts.length === 0) return false;
  if (!step.research.facts.every((f) => f.status === "verified")) return false;
  const all = chainFacts(chain);
  const ctx = makeCtx(chain, emptyJourney());
  return citedFactIds(step, ctx).every((id) => all.get(id)?.status === "verified");
}

export type StepStatus = "done" | "current" | "locked" | "not-needed" | "coming-next";

/**
 * Roadmap status for every step, in order. Steps that aren't shipped yet show "coming-next"
 * and are skipped over, so the journey still works end to end with only some steps built.
 */
export function roadmap(chain: Chain, journey: Journey): { step: StepSpec; status: StepStatus; choice?: string }[] {
  const ctx = makeCtx(chain, journey);
  let blocked = false;
  return chain.steps.map((step) => {
    const choice = ctx.choice(step.id);
    if (!step.needed(ctx)) return { step, status: "not-needed" as const };
    if (!isShipped(chain, step)) return { step, status: "coming-next" as const };
    if (blocked) return { step, status: "locked" as const };
    if (choice) return { step, status: "done" as const, choice };
    blocked = true;
    return { step, status: "current" as const };
  });
}

/** Can the user open this step now (done or current)? */
export function canOpen(chain: Chain, journey: Journey, stepId: string): boolean {
  const row = roadmap(chain, journey).find((r) => r.step.id === stepId);
  return row?.status === "done" || row?.status === "current";
}

export function firstSentence(text: string): string {
  const m = text.match(/^.*?[.!?](?=\s|$)/);
  return (m ? m[0] : text).trim();
}

const points = (n: number) => `${n} point${n === 1 ? "" : "s"}`;

export type Ranked = { optionId: string; name: string; percent: number };

export function rank(model: StepModel): Ranked[] {
  const data = {
    options: model.options,
    criteria: model.criteria.map((c) => ({ ...c, kind: "rating" as const })),
    scores: Object.fromEntries(
      model.options.map((o) => [
        o.id,
        Object.fromEntries(model.criteria.map((c) => [c.id, model.cells[o.id][c.id].rating])),
      ]),
    ),
  };
  const order = new Map(model.options.map((o, i) => [o.id, i]));
  return compare(data)
    .map((r) => ({
      optionId: r.optionId,
      name: model.options[order.get(r.optionId)!].name,
      percent: r.percent ?? 0,
    }))
    .sort((a, b) => b.percent - a.percent || order.get(a.optionId)! - order.get(b.optionId)!);
}

export function leaderOf(step: StepSpec, ctx: Ctx): string {
  const m = step.model(ctx);
  return m.options.length === 0 ? "" : rank(m)[0].optionId;
}

/** Answers allowed now for a question (pick-several questions hide some chips in some contexts). */
export function visibleAnswers(q: QuestionSpec, ctx: Ctx) {
  const hidden = q.chips?.hidden?.(ctx) ?? [];
  return q.answers.filter((a) => a.id === "none" || !a.id.split("+").some((c) => hidden.includes(c)));
}

/** True if some allowed answer to this question would change the step's leader, given the other answers. */
export function canChange(step: StepSpec, qid: string, ctx: Ctx): boolean {
  const q = step.questions.find((x) => x.id === qid);
  if (!q) return false;
  const leaders = new Set(visibleAnswers(q, ctx).map((a) => leaderOf(step, ctx.with(qid, a.id))));
  return leaders.size > 1;
}

/** Every combination of chip ids (sorted in chip order), as answers. pick = exact count, else any subset incl. "none". */
export function chipAnswers(
  options: { id: string; label: string }[],
  pick: number | undefined,
  ifText: (labels: string[]) => string,
): AnswerSpec[] {
  const out: AnswerSpec[] = [];
  const n = options.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    const chosen = options.filter((_, i) => mask & (1 << i));
    if (pick !== undefined && chosen.length !== pick) continue;
    const labels = chosen.map((o) => o.label);
    out.push({
      id: chosen.length ? chosen.map((o) => o.id).join("+") : "none",
      label: chosen.length ? labels.join(" + ") : "None of these",
      ifText: ifText(labels),
    });
  }
  return out;
}

/** Same journey with one answer changed. */
function withAnswer(journey: Journey, qid: string, aid: string): Journey {
  return { ...journey, answers: { ...journey.answers, [qid]: aid } };
}

export type Argument = { criterion: string; why: string; facts: Fact[] };
export type Flip = { questionId: string; ifText: string; optionId: string; name: string } | null;

export type Verdict = {
  ranked: Ranked[];
  leader: Ranked;
  runnerUp: Ranked;
  margin: number;
  confidence: "clear" | "close";
  /** One sentence: the first sentence of the strongest reason. */
  summary: string;
  /** Set when the answers pull in opposite directions; forces a close call. */
  conflict?: string;
  arguments: Argument[];
  counter: { text: string; facts: Fact[]; whyItLoses: string };
  flip: Flip;
  /** For steps with price inputs: the price at which the runner-up would take the lead. */
  priceFlip: { optionId: string; name: string; price: number } | null;
  numbers: NumberLine[];
  model: StepModel;
};

export function verdict(chain: Chain, step: StepSpec, journey: Journey): Verdict {
  const ctx = makeCtx(chain, journey);
  const model = step.model(ctx);
  const ranked = rank(model);
  const leader = ranked[0];
  const only = ranked.length === 1;
  const runnerUp = ranked[1] ?? leader;
  const margin = only ? 100 : leader.percent - runnerUp.percent;

  // Arguments: where the leader beats the runner-up most, weighted by what the user said matters.
  const L = model.cells[leader.optionId];
  const R = model.cells[runnerUp.optionId];
  const byEdge = [...model.criteria]
    .map((c) => ({ c, edge: c.weight * (L[c.id].rating - R[c.id].rating), own: c.weight * L[c.id].rating }))
    .sort((a, b) => b.edge - a.edge || b.own - a.own);
  // Lead with what the person said matters most (weight 4+) wherever the leader is at least as good there,
  // then the biggest weighted edges.
  const priority = byEdge
    .filter((x) => x.c.weight >= 4 && L[x.c.id].rating >= R[x.c.id].rating && (only || x.edge > 0 || L[x.c.id].rating >= 4))
    .sort((a, b) => b.c.weight - a.c.weight);
  const picked = [...priority, ...byEdge.filter((x) => x.edge > 0 && !priority.includes(x))].slice(0, 2);
  // Fill to two only with real strengths (4+ of 5), never with a weakness.
  for (const x of [...byEdge].sort((a, b) => b.own - a.own)) {
    if (picked.length >= 2) break;
    if (!picked.includes(x) && L[x.c.id].rating >= 4) picked.push(x);
  }
  const args: Argument[] = picked.map(({ c }) => ({
    criterion: c.name,
    why: L[c.id].why,
    facts: factsById(chain, L[c.id].factIds),
  }));

  const conflict = step.conflict?.(ctx);
  const against = step.against(leader.optionId, ctx);
  const top = byEdge[0]?.c.name.toLowerCase() ?? "what matters to you";
  const counter = {
    text: against.text,
    facts: factsById(chain, against.factIds),
    whyItLoses: only
      ? "It's the only car we track that fits everything you need."
      : margin > CLOSE_CALL_POINTS
        ? `It still leads ${runnerUp.name} by ${points(margin)}, mostly on ${top}.`
        : margin === 0
          ? `It ties ${runnerUp.name} on points and edges ahead on ${top}.`
          : `Close: it leads ${runnerUp.name} by only ${points(margin)}, on ${top}.`,
  };

  return {
    ranked,
    leader,
    runnerUp,
    margin,
    confidence: margin <= CLOSE_CALL_POINTS || conflict ? "close" : "clear",
    conflict,
    summary: firstSentence(args[0]?.why ?? ""),
    arguments: args,
    counter,
    flip: findFlip(chain, step, journey, leader.optionId, model),
    priceFlip: only ? null : findPriceFlip(chain, step, journey, leader.optionId, runnerUp),
    numbers: model.numbers,
    model,
  };
}

/** The first single answer change (this step's questions first, then earlier ones it uses) that changes the leader. */
export function findFlip(
  chain: Chain,
  step: StepSpec,
  journey: Journey,
  leaderId: string,
  model = step.model(makeCtx(chain, journey)),
): Flip {
  const ctx = makeCtx(chain, journey);
  const questions = allQuestions(chain);
  const ids = [...stepQuestions(step, ctx).map((q) => q.id), ...step.uses];
  for (const qid of ids) {
    const q = questions.get(qid);
    if (!q) continue;
    const current = ctx.answer(qid);
    for (const a of visibleAnswers(q, ctx)) {
      if (a.id === current) continue;
      const alt = makeCtx(chain, withAnswer(journey, qid, a.id));
      const altModel = step.model(alt);
      if (altModel.options.length === 0) continue;
      const altLeader = rank(altModel)[0].optionId;
      if (altLeader !== leaderId) {
        const name = altModel.options.find((o) => o.id === altLeader)?.name ?? model.options.find((o) => o.id === altLeader)?.name ?? altLeader;
        return { questionId: qid, ifText: a.ifText, optionId: altLeader, name };
      }
    }
  }
  return null;
}

/** "Based on" list: earlier answers this step reuses, with the step they came from. */
export function carried(chain: Chain, step: StepSpec, journey: Journey) {
  const ctx = makeCtx(chain, journey);
  return step.uses
    .map((qid) => {
      const from = chain.steps.find((s) => s.questions.some((q) => q.id === qid))!;
      const q = from.questions.find((x) => x.id === qid)!;
      if (!ctx.answered(qid)) return null;
      const a = q.answers.find((x) => x.id === ctx.answer(qid))!;
      return { questionId: qid, prompt: q.prompt, label: a.label, from };
    })
    .filter((x) => x !== null);
}

/** Highest price (to the nearest $100) at which the runner-up would overtake the leader, if any. */
export function findPriceFlip(
  chain: Chain,
  step: StepSpec,
  journey: Journey,
  leaderId: string,
  runnerUp: Ranked,
): Verdict["priceFlip"] {
  if (!step.priceInputs) return null;
  const input = step.priceInputs(makeCtx(chain, journey)).find((p) => p.id === runnerUp.optionId);
  if (!input) return null;
  const current = input.entered ?? input.listed;
  const leads = (price: number) =>
    leaderOf(step, makeCtx(chain, { ...journey, prices: { ...journey.prices, [input.id]: price } })) === input.id;
  let lo = Math.round(current * 0.5);
  if (!leads(lo)) return null;
  let hi = current;
  while (hi - lo > 100) {
    const mid = Math.round((lo + hi) / 2);
    if (leads(mid)) lo = mid;
    else hi = mid;
  }
  return { optionId: input.id, name: runnerUp.name, price: Math.floor(lo / 100) * 100 };
}
