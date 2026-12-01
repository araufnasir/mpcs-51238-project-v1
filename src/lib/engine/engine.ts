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

/** One way out of a no-match result: change one answer (or two) and this many options appear. */
export type Fix = {
  changes: { questionId: string; answerId: string; label: string; short: string }[];
  /** e.g. "Drop AWD and 3 trucks fit." */
  sentence: string;
  count: number;
};

export type Blocked = {
  /** e.g. "Truck + AWD for snow matches nothing." */
  headline: string;
  fixes: Fix[];
};

const RELAXED = new Set(["any", "none", "unsure", "either"]);

function optionCount(step: StepSpec, ctx: Ctx): number {
  const m = step.model(ctx);
  return m.options.length === 0 ? 0 : (m.count ?? m.options.length);
}

/** Candidate single-answer relaxations for a question, most permissive first. */
function relaxationsFor(step: StepSpec, q: QuestionSpec, ctx: Ctx) {
  const current = ctx.answer(q.id);
  if (q.chips) {
    // Pick-several: drop chosen chips, fewest first (keeps as much of what they asked for as possible).
    if (current === "none") return [];
    const chosen = current.split("+");
    const label = (c: string) => shortChip(q.chips!.options.find((o) => o.id === c)?.label ?? c);
    const from = chosen.map((c) => q.chips!.options.find((o) => o.id === c)?.label ?? c).join(" + ");
    const out: { answerId: string; label: string; from: string }[] = [];
    for (let mask = 1; mask < 1 << chosen.length; mask++) {
      const drop = chosen.filter((_, i) => mask & (1 << i));
      const rest = chosen.filter((c) => !drop.includes(c));
      const names = drop.map(label);
      out.push({
        answerId: rest.length ? rest.join("+") : "none",
        label: `Drop ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]}`,
        from,
      });
    }
    return out.sort((a, b) => a.label.split(/,| and /).length - b.label.split(/,| and /).length);
  }
  const from = q.answers.find((a) => a.id === current)?.label ?? current;
  if (q.ordered) {
    // A scale: try the next answers up, nearest first.
    const i = q.answers.findIndex((a) => a.id === current);
    return q.answers
      .slice(i + 1)
      .filter((a) => !RELAXED.has(a.id))
      .map((a) => ({ answerId: a.id, label: `Change ${q.short ?? "this answer"} to "${a.label}"`, from }));
  }
  return visibleAnswers(q, ctx)
    .filter((a) => a.id !== current)
    .sort((a, b) => Number(RELAXED.has(b.id)) - Number(RELAXED.has(a.id)))
    .map((a) => ({ answerId: a.id, label: `Change ${q.short ?? "this answer"} to "${a.label}"`, from }));
}

const shortChip = (label: string) => label.replace(/ for snow$/, "").replace(/^Towing or hauling$/, "towing");

/**
 * Why a step has no result, and the smallest set of answer changes (one, else two) that gives at least
 * one option. Budget fixes come last unless budget is the only way out. At most `max` fixes.
 */
export function blockers(step: StepSpec, ctx: Ctx, max = 2): Blocked | null {
  if (optionCount(step, ctx) > 0) return null;
  // Only answers the person actually gave can be "in the way".
  const qs = step.questions.filter((q) => ctx.answered(q.id));
  const isBudget = (qid: string) => qid === "budget";
  const describe = (n: number, alt: Ctx) =>
    `${step.describeCount?.(n, alt) ?? `${n} option${n === 1 ? "" : "s"}`} ${n === 1 ? "fits" : "fit"}`;

  const singles: Fix[] = [];
  const fromLabels = new Map<string, string>();
  for (const q of qs) {
    let best: Fix | null = null;
    for (const r of relaxationsFor(step, q, ctx)) {
      const alt = ctx.with(q.id, r.answerId);
      const n = optionCount(step, alt);
      if (n > 0 && (!best || (!q.chips && !q.ordered && n > best.count))) {
        best = {
          changes: [{ questionId: q.id, answerId: r.answerId, label: r.label, short: q.short ?? q.id }],
          sentence: `${r.label} and ${describe(n, alt)}.`,
          count: n,
        };
        fromLabels.set(q.id, r.from);
      }
    }
    if (best) singles.push(best);
  }
  // Relax the finest-grained answers first (later questions refine earlier ones), budget always last.
  const pos = (f: Fix) => Math.min(...f.changes.map((c) => step.questions.findIndex((q) => q.id === c.questionId)));
  const order = (a: Fix, b: Fix) =>
    Number(a.changes.some((c) => isBudget(c.questionId))) - Number(b.changes.some((c) => isBudget(c.questionId))) ||
    pos(b) - pos(a) ||
    b.count - a.count;

  let fixes = singles.sort(order);
  if (!fixes.length) {
    // No single change works: try pairs of changes.
    const pairs: Fix[] = [];
    for (let i = 0; i < qs.length; i++) {
      for (let k = i + 1; k < qs.length; k++) {
        for (const r1 of relaxationsFor(step, qs[i], ctx)) {
          for (const r2 of relaxationsFor(step, qs[k], ctx)) {
            const alt = ctx.with(qs[i].id, r1.answerId).with(qs[k].id, r2.answerId);
            const n = optionCount(step, alt);
            if (n > 0) {
              pairs.push({
                changes: [
                  { questionId: qs[i].id, answerId: r1.answerId, label: r1.label, short: qs[i].short ?? qs[i].id },
                  { questionId: qs[k].id, answerId: r2.answerId, label: r2.label, short: qs[k].short ?? qs[k].id },
                ],
                sentence: `${r1.label}, ${r2.label.charAt(0).toLowerCase()}${r2.label.slice(1)}, and ${describe(n, alt)}.`,
                count: n,
              });
              fromLabels.set(qs[i].id, r1.from);
              fromLabels.set(qs[k].id, r2.from);
            }
          }
        }
      }
    }
    fixes = pairs.sort(order);
  }
  if (!fixes.length) {
    // Still nothing: relax every answer to its most open option, then put back each change that isn't
    // needed. Always ends with a working (and close to minimal) set of changes.
    let changes = qs
      .map((q) => {
        const r = relaxationsFor(step, q, ctx);
        const open = r.find((x) => RELAXED.has(x.answerId)) ?? r.at(-1);
        return open ? { q, r: open } : null;
      })
      .filter((x) => x !== null);
    const apply = (cs: typeof changes) => cs.reduce((c, x) => c.with(x.q.id, x.r.answerId), ctx);
    if (optionCount(step, apply(changes)) > 0) {
      for (const x of [...changes]) {
        const without = changes.filter((y) => y !== x);
        if (optionCount(step, apply(without)) > 0) changes = without;
      }
      const alt = apply(changes);
      const n = optionCount(step, alt);
      const labels = changes.map((x, i) => (i === 0 ? x.r.label : x.r.label.charAt(0).toLowerCase() + x.r.label.slice(1)));
      for (const x of changes) fromLabels.set(x.q.id, x.r.from);
      fixes = [
        {
          changes: changes.map((x) => ({ questionId: x.q.id, answerId: x.r.answerId, label: x.r.label, short: x.q.short ?? x.q.id })),
          sentence: `${labels.slice(0, -1).join(", ")}${labels.length > 1 ? ", and " : ""}${labels.at(-1)}: then ${describe(n, alt)}.`,
          count: n,
        },
      ];
    }
  }
  fixes = fixes.slice(0, max);
  const qIndex = (qid: string) => step.questions.findIndex((q) => q.id === qid);
  const blocking = [...new Set(fixes.flatMap((f) => f.changes.map((c) => c.questionId)))].sort((a, b) => qIndex(a) - qIndex(b));
  const names = blocking.map((qid) => fromLabels.get(qid)).filter(Boolean);
  return {
    headline: names.length ? `${names.join(" + ")} matches nothing we track.` : "Nothing we track matches all of your answers.",
    fixes,
  };
}

/**
 * "Widen the search" when a result exists but the person can't find it: the smallest single relaxations
 * of their own answers that add options (the same candidates as `blockers`: drop chosen chips fewest
 * first, the next band up on a scale, "any" / "either" elsewhere). Budget comes last, finest-grained first.
 */
export function widen(step: StepSpec, ctx: Ctx, max = 3): Fix[] {
  const now = optionCount(step, ctx);
  if (now === 0) return [];
  const qs = step.questions.filter((q) => ctx.answered(q.id));
  const describe = (n: number, alt: Ctx) =>
    `${step.describeCount?.(n, alt) ?? `${n} option${n === 1 ? "" : "s"}`} ${n === 1 ? "fits" : "fit"}`;
  const fixes: Fix[] = [];
  for (const q of qs) {
    const candidates = relaxationsFor(step, q, ctx).filter(
      (r) => q.answers.some((a) => a.id === r.answerId) && (q.chips || q.ordered || RELAXED.has(r.answerId)),
    );
    for (const r of candidates) {
      const alt = ctx.with(q.id, r.answerId);
      const n = optionCount(step, alt);
      if (n > now) {
        fixes.push({
          changes: [{ questionId: q.id, answerId: r.answerId, label: r.label, short: q.short ?? q.id }],
          sentence: `${r.label} and ${describe(n, alt)}, up from ${now}.`,
          count: n,
        });
        break; // the nearest relaxation for this answer only
      }
    }
  }
  const pos = (f: Fix) => step.questions.findIndex((q) => q.id === f.changes[0].questionId);
  const budgetLast = (f: Fix) => Number(f.changes[0].questionId === "budget");
  return fixes.sort((a, b) => budgetLast(a) - budgetLast(b) || pos(b) - pos(a)).slice(0, max);
}

/**
 * One line on how `altId` differs from `baseId` in a step's scored comparison, said once: the criterion's
 * comparative lead and the value ("Lower 5-year cost: about $37,507 in price and fuel. Behind on fuel
 * efficiency."), never a lead followed by a sentence that repeats it.
 */
export function difference(model: StepModel, baseId: string, altId: string): string {
  const A = model.cells[altId];
  const B = model.cells[baseId];
  if (!A) return "";
  const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  const valueOf = (cid: string) => A[cid].value ?? firstSentence(A[cid].why).replace(/\.$/, "");
  if (!B) {
    const best = [...model.criteria].sort((x, y) => y.weight * A[y.id].rating - x.weight * A[x.id].rating)[0];
    return best ? `${best.name}: ${valueOf(best.id)}.` : "";
  }
  const diffs = model.criteria.map((c) => ({ c, d: c.weight * (A[c.id].rating - B[c.id].rating) }));
  const gain = diffs.filter((x) => x.d > 0).sort((x, y) => y.d - x.d)[0];
  const loss = diffs.filter((x) => x.d < 0).sort((x, y) => x.d - y.d)[0];
  if (gain) {
    const lead = gain.c.better ?? `Better on ${lower(gain.c.name)}`;
    return `${lead}: ${valueOf(gain.c.id)}.${loss ? ` Behind on ${lower(loss.c.name)}.` : ""}`;
  }
  return loss ? `Behind on ${lower(loss.c.name)}: ${valueOf(loss.c.id)}.` : "Scores the same on everything we score.";
}
