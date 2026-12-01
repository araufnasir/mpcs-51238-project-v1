import { test } from "node:test";
import assert from "node:assert/strict";
import { carChain } from "../../content/car/chain.ts";
import { findLinks } from "../../content/car/find.ts";
import { BUDGET_CAP, spendFor, VERSIONS } from "../../content/car/steps/which.ts";
import { planCost } from "../../content/car/tco.ts";
import {
  answerChangesLater,
  applyAnswer,
  applyChoice,
  applyRelax,
  laterChanges,
  nextBest,
  park,
  swapTo,
  widenFixes,
} from "./alternatives.ts";
import { emptyJourney, getStep, makeCtx, nextQuestion, rank, roadmap, visibleAnswers } from "./engine.ts";
import { sanitizeJourney } from "./journey.ts";
import type { Journey } from "./types.ts";

const which = getStep(carChain, "which")!;

/** Walk the whole chain: given answers where provided, else the first allowed one; take each recommendation. */
function finish(given: Record<string, string>): Journey {
  let j: Journey = { ...emptyJourney(), answers: { ...given } };
  for (const step of carChain.steps) {
    if (!step.needed(makeCtx(carChain, j))) continue;
    for (let i = 0; i < 12; i++) {
      const q = nextQuestion(step, makeCtx(carChain, j));
      if (!q) break;
      j = { ...j, answers: { ...j.answers, [q.id]: visibleAnswers(q, makeCtx(carChain, j))[0].id } };
    }
    const m = step.model(makeCtx(carChain, j));
    assert.ok(m.options.length > 0, `${step.id} has a result`);
    j = applyChoice(carChain, j, step.id, step.id === "whether" ? "car" : rank(m)[0].optionId);
  }
  return sanitizeJourney(carChain, j);
}

/** A valid plan: every step done, each choice one its step offers now, and the cost block and links build. */
function assertValidPlan(j: Journey) {
  assert.ok(roadmap(carChain, j).every((r) => r.status === "done" || r.status === "not-needed"), "every step decided");
  const ctx = makeCtx(carChain, j);
  for (const step of carChain.steps.filter((s) => s.needed(ctx))) {
    assert.ok(step.model(ctx).options.some((o) => o.id === j.choices[step.id]), `${step.id}: ${j.choices[step.id]} is offered`);
  }
  assert.ok(planCost(ctx), "cost block builds");
  assert.ok(findLinks(ctx).length > 0, "Find it links build");
  assert.deepEqual(sanitizeJourney(carChain, j), j, "survives the sanitizer unchanged");
}

const USED_SUV = {
  "drive-days": "most",
  transit: "no",
  budget: "20to30",
  "new-used": "used",
  body: "suv",
  needs: "awd",
  priorities: "cost+reliability",
};

test("Try the next best: swapping to a runner-up keeps every answer, recomputes steps 4-5 and keeps 'was'", () => {
  const plan = finish(USED_SUV);
  assertValidPlan(plan);
  const next = nextBest(carChain, plan);
  assert.ok(next.length >= 1 && next.length <= 2);
  for (const n of next) {
    assert.notEqual(n.optionId, plan.choices.which);
    assert.ok(n.line.length > 0 && n.line.length <= 200, `${n.name}: one line`);
    const swapped = swapTo(carChain, plan, n.optionId)!;
    assert.ok(swapped, `${n.name} is accepted`);
    assert.equal(swapped.choices.which, n.optionId);
    assert.deepEqual(swapped.answers, plan.answers, "answers untouched");
    assert.equal(swapped.replaced?.which?.[0], plan.choices.which, "old pick shown as was");
    assertValidPlan(swapped);
    assert.notDeepEqual(planCost(makeCtx(carChain, swapped)), planCost(makeCtx(carChain, plan)), "cost follows the new car");
  }
  // Swapping back moves the other car into "was", with no repeats.
  const there = swapTo(carChain, plan, next[0].optionId)!;
  const back = swapTo(carChain, there, plan.choices.which!)!;
  assert.equal(back.choices.which, plan.choices.which);
  assert.deepEqual(back.replaced?.which, [next[0].optionId]);
});

test("next-best lines say the difference once: a lead and a value, no repeated phrases", () => {
  const lines = new Set<string>();
  for (const budget of ["5to10", "10to20", "20to30", "over30"]) {
    for (const body of ["sedan", "suv", "any", "truck"]) {
      for (const priorities of ["cost+reliability", "safety+space", "efficiency+fun"]) {
        let plan: Journey;
        try {
          plan = finish({ ...USED_SUV, budget, body, needs: "none", priorities });
        } catch {
          continue; // no result for this combination: covered by the no-match tests
        }
        for (const n of nextBest(carChain, plan)) lines.add(n.line);
      }
    }
  }
  assert.ok(lines.size >= 10, `checked ${lines.size} lines`);
  const LEAD = /^(Lower price|Lower 5-year cost|Better fuel efficiency|More reliable|Safer|More space|More payload|Higher towing capacity|Behind on [a-z0-9 -]+): [^:]+\.( Behind on [a-z0-9 -]+\.)?$/;
  for (const line of lines) {
    assert.match(line, LEAD);
    assert.ok(!/\bhere\b/i.test(line), `no shortlist-relative wording: ${line}`);
    assert.ok(!line.includes("Better on total cost over 5 years"), line);
    const words = line.toLowerCase().replace(/[^a-z0-9$, ]/g, " ").split(/\s+/).filter(Boolean);
    const seen = new Set<string>();
    for (let i = 0; i + 3 <= words.length; i++) {
      const tri = words.slice(i, i + 3).join(" ");
      assert.ok(!seen.has(tri), `"${tri}" repeated in: ${line}`);
      seen.add(tri);
    }
    const [lead] = line.split(":");
    assert.ok(!line.slice(lead.length + 1).toLowerCase().includes(lead.toLowerCase()), `lead repeated: ${line}`);
  }
});

test("a swapped-in car that isn't a runner-up (over budget, fails a hard filter, unknown) is rejected", () => {
  const plan = finish(USED_SUV);
  const ctx = makeCtx(carChain, plan);
  const cap = BUDGET_CAP[ctx.answer("budget")];
  const overBudget = VERSIONS.find((v) => v.model.body === "suv" && v.used && spendFor(v, ctx) > cap)!;
  const wrongBody = VERSIONS.find((v) => v.model.body === "sedan" && v.used && spendFor(v, ctx) <= cap)!;
  const noAwd = VERSIONS.find((v) => v.model.body === "suv" && !which.model(ctx).options.some((o) => o.id === v.id) && spendFor(v, ctx) <= cap);
  assert.ok(overBudget && wrongBody);
  for (const id of [overBudget.id, wrongBody.id, noAwd?.id, "nope", "__proto__", plan.choices.which!, ""]) {
    if (id === undefined) continue;
    assert.equal(swapTo(carChain, plan, id), null, `${id} rejected`);
  }
  // Without a Step 3 pick there's nothing to swap.
  assert.deepEqual(nextBest(carChain, emptyJourney()), []);
});

test("Widen the search: each relaxation keeps the other answers and returns a larger, non-empty shortlist", () => {
  const plan = finish({ ...USED_SUV, budget: "10to20" });
  const fixes = widenFixes(carChain, plan);
  assert.ok(fixes.length >= 1, "something to widen");
  const before = which.model(makeCtx(carChain, plan)).count ?? 0;
  for (const f of fixes) {
    assert.equal(f.changes.length, 1);
    const widened = applyRelax(carChain, plan, "which", f.changes.map((c) => `${c.questionId}=${c.answerId}`))!;
    assert.ok(widened, f.sentence);
    const changed = new Set(f.changes.map((c) => c.questionId));
    for (const [qid, aid] of Object.entries(plan.answers)) if (!changed.has(qid)) assert.equal(widened.answers[qid], aid, `${qid} kept`);
    const after = which.model(makeCtx(carChain, widened));
    assert.ok((after.count ?? 0) > before && after.options.length > 0, `${f.sentence}: more cars`);
    assertValidPlan(widened);
  }
  // Budget is offered last, and only the nearest band up that adds cars.
  const budget = fixes.findIndex((f) => f.changes[0].questionId === "budget");
  if (budget >= 0) {
    assert.equal(budget, fixes.length - 1);
    const q = which.questions.find((x) => x.id === "budget")!;
    const ids = q.answers.map((a) => a.id);
    const from = ids.indexOf(plan.answers.budget);
    const to = ids.indexOf(fixes[budget].changes[0].answerId);
    assert.ok(to > from);
    for (const id of ids.slice(from + 1, to)) {
      assert.ok((which.model(makeCtx(carChain, { ...plan, answers: { ...plan.answers, budget: id } })).count ?? 0) <= before, `${id} adds nothing`);
    }
  }
  // Invalid relaxations are refused.
  assert.equal(applyRelax(carChain, plan, "which", ["budget=lots"]), null);
  assert.equal(applyRelax(carChain, plan, "which", ["drive-days=few"]), null, "not a Step 3 question");
  assert.equal(applyRelax(carChain, plan, "which", []), null);
});

test("reopening an earlier step keeps later answers, and later choices change only when the change alters them", () => {
  const plan = finish(USED_SUV);
  let unchanged = 0;
  let altered = 0;
  for (const step of carChain.steps.slice(0, 3)) {
    const ctx = makeCtx(carChain, plan);
    for (const q of step.questions.filter((x) => plan.answers[x.id] !== undefined)) {
      for (const a of visibleAnswers(q, ctx)) {
        if (a.id === plan.answers[q.id]) continue;
        const after = applyAnswer(carChain, plan, q.id, a.id);
        for (const [qid, aid] of Object.entries(plan.answers)) if (qid !== q.id) assert.equal(after.answers[qid], aid, `${q.id}=${a.id} kept ${qid}`);
        const later = laterChanges(carChain, plan, after, step.id);
        assert.equal(answerChangesLater(carChain, plan, q.id, a.id), later.length > 0, "the note matches what happens");
        if (later.length === 0) unchanged++;
        else altered++;
        // Whatever changed is still a valid choice for its step (or was cleared because nothing fits).
        const actx = makeCtx(carChain, after);
        for (const s of carChain.steps.filter((x) => x.needed(actx) && after.choices[x.id])) {
          assert.ok(s.model(actx).options.some((o) => o.id === after.choices[s.id]), `${q.id}=${a.id}: ${s.id} valid`);
        }
      }
    }
  }
  assert.ok(unchanged > 0 && altered > 0, `both kinds seen (${unchanged} unchanged, ${altered} altered)`);

  // A change that leaves nothing on the shortlist clears only the Step 3 choice; Step 3 reopens with fixes.
  const broke = applyAnswer(carChain, plan, "budget", "under5");
  assert.equal(broke.choices.which, undefined);
  assert.equal(broke.choices.pay, plan.choices.pay);
  assert.equal(roadmap(carChain, broke).find((r) => r.status === "current")?.step.id, "which");
});

test("an option you chose against the recommendation is kept when an earlier change still offers it", () => {
  const plan = finish(USED_SUV);
  const ctx = makeCtx(carChain, plan);
  const pay = getStep(carChain, "pay")!;
  const other = pay.model(ctx).options.find((o) => o.id !== plan.choices.pay)!;
  const overridden = applyChoice(carChain, plan, "pay", other.id);
  const next = nextBest(carChain, overridden)[0];
  const swapped = swapTo(carChain, overridden, next.optionId)!;
  if (pay.model(makeCtx(carChain, swapped)).options.some((o) => o.id === other.id)) assert.equal(swapped.choices.pay, other.id);
});

test("Save for later: marked waiting, nothing else changes; any later change brings it back", () => {
  const plan = finish(USED_SUV);
  const parked = sanitizeJourney(carChain, park(plan));
  assert.equal(parked.waiting, true);
  assert.deepEqual({ ...parked, waiting: undefined }, { ...plan, waiting: undefined });
  const back = swapTo(carChain, parked, nextBest(carChain, parked)[0].optionId)!;
  assert.equal(back.waiting, undefined);
});

test("old saved journeys still load; replaced and waiting are validated", () => {
  const old = { chain: "car", version: 2, answers: { body: "suv" }, choices: { whether: "car", which: "cx5-used" }, prices: {} };
  const clean = sanitizeJourney(carChain, old);
  assert.equal(clean.replaced, undefined);
  assert.equal(clean.waiting, undefined);
  assert.equal(clean.choices.which, "cx5-used");

  const hostile = JSON.parse(
    '{"chain":"car","version":2,"answers":{},"choices":{"which":"cx5-used"},"prices":{},' +
      '"replaced":{"__proto__":["x"],"which":["cx5-used","crv-used","crv-used","nope",42,"rav4-used","cx5-new","tucson-used"],"pay":"loan","bogus":["a"]},' +
      '"waiting":"yes"}',
  );
  const h = sanitizeJourney(carChain, hostile);
  assert.equal(({} as Record<string, unknown>).x, undefined);
  assert.ok(h.replaced?.which);
  assert.ok(!h.replaced.which.includes("cx5-used"), "never the current choice");
  assert.ok(h.replaced.which.every((id) => which.allOptionIds.includes(id)));
  assert.equal(new Set(h.replaced.which).size, h.replaced.which.length);
  assert.ok(h.replaced.which.length <= 3);
  assert.deepEqual(Object.keys(h.replaced), ["which"]);
  assert.equal(h.waiting, undefined, "only true counts");
});
