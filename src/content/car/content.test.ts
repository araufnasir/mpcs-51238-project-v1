// Rules every piece of car content must follow. These run over the real content.

import { test } from "node:test";
import assert from "node:assert/strict";
import { carChain } from "./chain.ts";
import { allQuestions, blockers, chainFacts, citedFactIds, isShipped, leaderOf, makeCtx, stepQuestions } from "../../lib/engine/engine.ts";
import { sanitizeJourney } from "../../lib/engine/journey.ts";
import { emptyJourney } from "../../lib/engine/engine.ts";
import type { Journey, StepSpec } from "../../lib/engine/types.ts";

const built = carChain.steps.filter((s) => s.built);
const questions = allQuestions(carChain);

/** Seeded PRNG so sampled journeys are the same on every run. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SAMPLE = 1500;

/**
 * Journeys over the questions and earlier choices a step depends on: every combination when that's
 * small, otherwise every single-answer variation of the defaults plus a fixed random sample.
 */
function journeysFor(step: StepSpec): Journey[] {
  const qids = [...step.questions.map((q) => q.id), ...step.uses];
  const earlier = carChain.steps.filter((s) => s.n < step.n && s.built);
  const axes: { set: (j: Journey, v: string) => Journey; values: string[] }[] = [
    ...qids.map((qid) => ({
      values: questions.get(qid)!.answers.map((a) => a.id),
      set: (j: Journey, v: string) => ({ ...j, answers: { ...j.answers, [qid]: v } }),
    })),
    ...earlier.map((s) => ({
      values: s.allOptionIds,
      set: (j: Journey, v: string) => ({ ...j, choices: { ...j.choices, [s.id]: v } }),
    })),
  ];
  const size = axes.reduce((n, a) => n * a.values.length, 1);
  if (size <= SAMPLE) {
    let out: Journey[] = [emptyJourney()];
    for (const a of axes) out = out.flatMap((j) => a.values.map((v) => a.set(j, v)));
    return out;
  }
  const out: Journey[] = [emptyJourney()];
  for (const a of axes) for (const v of a.values) out.push(a.set(emptyJourney(), v));
  const r = rng(step.n * 7919);
  for (let i = 0; i < SAMPLE; i++) {
    out.push(axes.reduce((j, a) => a.set(j, a.values[Math.floor(r() * a.values.length)]), emptyJourney()));
  }
  return out;
}

test("every fact has an https URL, a date, a unique id and a check status", () => {
  const seen = new Set<string>();
  for (const step of carChain.steps) {
    for (const f of step.research.facts) {
      assert.ok(!seen.has(f.id), `duplicate fact id ${f.id}`);
      seen.add(f.id);
      assert.match(f.url, /^https:\/\//, `${f.id} url`);
      assert.match(f.asOf, /^\d{4}(-\d{2}(-\d{2})?)?$/, `${f.id} asOf`);
      assert.ok(f.claim.length > 10, `${f.id} claim`);
      assert.ok(["verified", "unverified", "failed"].includes(f.status), `${f.id} status`);
    }
  }
});

test("built steps cite only facts that exist, and shipped steps only verified facts", () => {
  const facts = chainFacts(carChain);
  for (const step of built) {
    const shipped = isShipped(carChain, step);
    for (const j of journeysFor(step)) {
      for (const id of citedFactIds(step, makeCtx(carChain, j))) {
        assert.ok(facts.has(id), `${step.id} cites missing fact ${id}`);
        if (shipped) assert.equal(facts.get(id)!.status, "verified", `${step.id} cites unverified ${id}`);
      }
    }
  }
});

test("models are well-formed: every option rated 1-5 on every criterion, and has a dissent", () => {
  for (const step of built) {
    for (const j of journeysFor(step)) {
      const m = step.model(makeCtx(carChain, j));
      assert.ok(m.options.length >= 1 || m.empty, `${step.id} needs an option or an "empty" message`);
      for (const o of m.options) {
        assert.ok(step.allOptionIds.includes(o.id), `${step.id} option ${o.id} not in allOptionIds`);
        for (const c of m.criteria) {
          const r = m.cells[o.id]?.[c.id]?.rating;
          assert.ok(r !== undefined && r >= 1 && r <= 5, `${step.id} ${o.id}/${c.id} rating ${r}`);
        }
      }
      for (const c of m.criteria) assert.ok(c.weight >= 1 && c.weight <= 5, `${step.id} ${c.id} weight`);
    }
    for (const id of step.allOptionIds) {
      const a = step.against(id, makeCtx(carChain, emptyJourney()));
      assert.ok(a && a.text.length > 0, `${step.id} has no case against ${id}`);
    }
  }
});

test("every question can change the leader", () => {
  for (const step of built) {
    for (const q of step.questions) {
      const changes = journeysFor(step).some((j) => {
        const ctx = makeCtx(carChain, j);
        if (!stepQuestions(step, ctx).some((x) => x.id === q.id)) return false;
        const leaders = new Set(
          q.answers.map((a) => leaderOf(step, makeCtx(carChain, { ...j, answers: { ...j.answers, [q.id]: a.id } }))),
        );
        return leaders.size > 1;
      });
      assert.ok(changes, `${step.id}: question "${q.id}" never changes the leader, so it shouldn't be asked`);
    }
  }
});

test("each step asks at least 2 and at most 7 questions, and no question is asked twice", () => {
  const ids = carChain.steps.flatMap((s) => s.questions.map((q) => q.id));
  assert.equal(new Set(ids).size, ids.length, "question ids are unique across the chain");
  const prompts = carChain.steps.flatMap((s) => s.questions.map((q) => q.prompt.toLowerCase()));
  assert.equal(new Set(prompts).size, prompts.length, "no two questions ask the same thing");
  for (const step of built) {
    assert.ok(step.questions.length >= 2, `${step.id} defines ${step.questions.length}`);
    for (const j of journeysFor(step)) {
      const asked = stepQuestions(step, makeCtx(carChain, j)).length;
      assert.ok(asked <= 7, `${step.id} asks ${asked}`);
    }
  }
});

test("keyword match routes car lines to the chain and nothing else", () => {
  for (const line of ["should I buy a car?", "lease or buy", "Which SUV?", "is an EV worth it", "Corolla vs Civic"]) {
    assert.ok(carChain.matches(line), line);
  }
  for (const line of ["which job offer should I take?", "should I move to Denver", "careless spending"]) {
    assert.ok(!carChain.matches(line), line);
  }
});

test("verdict copy stays short: reasons and the case against are 1-2 sentences, about 3 lines on a phone", () => {
  const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean).length;
  for (const step of built) {
    for (const j of journeysFor(step)) {
      const ctx = makeCtx(carChain, j);
      const m = step.model(ctx);
      for (const o of m.options) {
        const a = step.against(o.id, ctx);
        assert.ok(a && a.text.length <= 140 && sentences(a.text) <= 2, `${step.id} against ${o.id}: "${a?.text}"`);
        for (const c of m.criteria) {
          const why = m.cells[o.id][c.id].why;
          assert.ok(why.length <= 140 && sentences(why) <= 2, `${step.id} ${o.id}/${c.id} too long (${why.length}): "${why}"`);
        }
      }
    }
  }
});

test("step 3 never shows a car over budget or failing a hard filter, and says so when it falls back", async () => {
  const { BUDGET_CAP, VERSIONS } = await import("./steps/which.ts");
  const { maybeFact } = await import("./facts.ts");
  const which = carChain.steps.find((s) => s.id === "which")!;
  for (const j of journeysFor(which)) {
    const ctx = makeCtx(carChain, j);
    const m = which.model(ctx);
    const cap = BUDGET_CAP[ctx.answer("budget")];
    const body = ctx.answer("body");
    const fuel = ctx.answer("fuel");
    const needs = ctx.answer("needs").split("+");
    for (const o of m.options) {
      const v = VERSIONS.find((x) => x.id === o.id)!;
      const price = Number(m.cells[o.id].price.why.match(/\$([\d,]+)/)![1].replace(/,/g, ""));
      assert.ok(price <= cap, `${o.id} at ${price} is over the ${cap} budget`);
      if (body !== "any") assert.equal(v.model.body, body, `${o.id} isn't a ${body}`);
      if (fuel !== "any") assert.equal(v.model.fuel, fuel, `${o.id} isn't ${fuel}`);
      if (needs.includes("awd")) assert.equal(maybeFact(`${v.model.id}-awd`), 1, `${o.id} has no AWD`);
      if (needs.includes("seats6")) assert.ok((maybeFact(`${v.model.id}-seats`) ?? 0) >= 6, `${o.id} has under 6 seats`);
      if (needs.includes("tow")) assert.ok((maybeFact(`${v.model.id}-tow`) ?? 0) > 0, `${o.id} can't tow`);
    }
    if (ctx.answer("new-used") === "new" && m.options.some((o) => o.id.endsWith("-used"))) {
      assert.match(m.notice ?? "", /No new car/, "falling back to used must be said plainly");
    }
  }
  // A price you enter counts too: quote a car above budget and it drops out.
  const j = { ...emptyJourney(), answers: { budget: "20to30", "new-used": "new", body: "sedan" } };
  const first = which.model(makeCtx(carChain, j)).options[0].id;
  const quoted = { ...j, prices: { [first]: 35_000 } };
  assert.ok(!which.model(makeCtx(carChain, quoted)).options.some((o) => o.id === first));
});

test("changing priorities can flip the step 3 leader", () => {
  const which = carChain.steps.find((s) => s.id === "which")!;
  const flips = journeysFor(which).some((j) => {
    const leaders = new Set(
      which.questions
        .find((q) => q.id === "priorities")!
        .answers.map((a) => leaderOf(which, makeCtx(carChain, { ...j, answers: { ...j.answers, priorities: a.id } }))),
    );
    return leaders.size > 1;
  });
  assert.ok(flips);
});

test("skipped questions never change the leader", () => {
  for (const step of built) {
    for (const j of journeysFor(step).slice(0, 400)) {
      const ctx = makeCtx(carChain, j);
      const asked = new Set(stepQuestions(step, ctx).map((q) => q.id));
      for (const q of step.questions) {
        if (asked.has(q.id)) continue;
        const leaders = new Set(q.answers.map((a) => leaderOf(step, ctx.with(q.id, a.id))));
        assert.ok(leaders.size <= 1, `${step.id}: skipped "${q.id}" would change the leader`);
      }
    }
  }
});

test("step 3's choice carries into step 4: its price, and used-car loan rates for a used car", () => {
  const pay = carChain.steps.find((s) => s.id === "pay")!;
  const base = { ...emptyJourney(), answers: { credit: "good", savings: "no" } };
  const used = pay.model(makeCtx(carChain, { ...base, choices: { whether: "car" as const, which: "cx5-used" } }));
  const price = used.numbers.find((n) => n.id === "price")!;
  assert.equal(price.value, 24496);
  assert.ok(used.numbers.find((n) => n.id === "loan-payment")!.factIds.includes("experian-apr-used-prime"));
  const fresh = pay.model(makeCtx(carChain, { ...base, choices: { whether: "car" as const, which: "cx5" }, prices: { cx5: 30000 } }));
  assert.equal(fresh.numbers.find((n) => n.id === "price")!.value, 30000);
  assert.ok(fresh.numbers.find((n) => n.id === "loan-payment")!.factIds.includes("experian-apr-new-prime"));
});

test("step 5 uses step 3's new-or-used answer instead of asking again", () => {
  const buy = carChain.steps.find((s) => s.id === "buy")!;
  assert.ok(!buy.questions.some((q) => /new or used/i.test(q.prompt)), "step 5 must not ask new vs used");
  for (const j of journeysFor(buy)) {
    const ctx = makeCtx(carChain, j);
    const ids = buy.model(ctx).options.map((o) => o.id);
    const used = j.choices.which?.endsWith("-used") ?? ctx.answer("new-used") === "used";
    if (used) assert.deepEqual(ids.sort(), ["cpo", "dealer", "private"]);
    else assert.ok(!ids.includes("private") && !ids.includes("cpo"), `new car offered ${ids}`);
    const note = buy.usingNote!(ctx)!;
    assert.equal(note.label, used ? "used" : "new");
    assert.equal(note.fromStep, "which");
  }
});

test("step 4 copy is accurate: 'average' rate when credit is unknown, depreciation scales with price", () => {
  const pay = carChain.steps.find((s) => s.id === "pay")!;
  const j = (credit: string, which: string) => ({
    ...emptyJourney(),
    answers: { "keep-years": "short", credit, savings: "no", down: "average" },
    choices: { whether: "car" as const, which },
  });
  const unsure = pay.model(makeCtx(carChain, j("unsure", "elantra")));
  assert.match(unsure.cells.loan.cost.why, /the 6\.35% average/);
  assert.doesNotMatch(unsure.cells.loan.cost.why, /for your credit/);
  assert.match(pay.model(makeCtx(carChain, j("good", "elantra"))).cells.loan.cost.why, /for your credit/);
  // KBB: a new car loses 39% in 3 years, so a $23,870 Elantra loses about $9,309, not 3 x AAA's $4,422.
  const dep = unsure.numbers.find((n) => n.id === "depreciation")!;
  assert.equal(dep.value, Math.round(23870 * 0.39));
  assert.match(unsure.cells.loan.cushion.why, /Assuming the average down payment/);
});

test("how much you depend on a car never changes buy vs lease in step 4", () => {
  const pay = carChain.steps.find((s) => s.id === "pay")!;
  for (const j of journeysFor(pay)) {
    const leaders = new Set(
      ["few", "some", "most"].flatMap((days) =>
        ["yes", "partly", "no"].map((transit) =>
          leaderOf(pay, makeCtx(carChain, { ...j, answers: { ...j.answers, "drive-days": days, transit } })),
        ),
      ),
    );
    assert.equal(leaders.size, 1, `step 4 changed with step 1 dependence: ${[...leaders]}`);
  }
});

test("keeping a car 7+ years at under 10,000 miles never returns lease", () => {
  const pay = carChain.steps.find((s) => s.id === "pay")!;
  for (const j of journeysFor(pay)) {
    const answers = { ...j.answers, "keep-years": "long", miles: "low" };
    assert.notEqual(leaderOf(pay, makeCtx(carChain, { ...j, answers })), "lease");
  }
});

test("truck + AWD shows blocker buttons; relaxing one keeps the other answers and finds cars", () => {
  const which = carChain.steps.find((s) => s.id === "which")!;
  const answers = { budget: "over40", "new-used": "new", body: "truck", needs: "awd", priorities: "cost+safety", miles: "high" };
  const journey = { ...emptyJourney(), answers, choices: { whether: "car" as const } };
  const ctx = makeCtx(carChain, journey);
  assert.equal(which.model(ctx).options.length, 0);
  const b = blockers(which, ctx)!;
  assert.ok(b && b.fixes.length >= 1 && b.fixes.length <= 2);
  assert.match(b.headline, /Truck \+ AWD/);
  assert.equal(b.fixes[0].sentence, "Drop AWD and 3 trucks fit.");
  assert.notEqual(b.fixes[0].changes[0].questionId, "budget");
  for (const f of b.fixes) {
    // What the "Relax this and see" button saves: only these answers change.
    const relaxed = sanitizeJourney(carChain, {
      ...journey,
      answers: { ...journey.answers, ...Object.fromEntries(f.changes.map((c) => [c.questionId, c.answerId])) },
    });
    const changed = new Set(f.changes.map((c) => c.questionId));
    for (const [k, v] of Object.entries(answers)) if (!changed.has(k)) assert.equal(relaxed.answers[k], v, `kept ${k}`);
    assert.deepEqual(relaxed.choices, journey.choices);
    assert.ok(which.model(makeCtx(carChain, relaxed)).options.length > 0, `"${f.sentence}" finds cars`);
  }
});

test("every no-match state in every step offers a fix that leads to a result, budget last", () => {
  for (const step of built) {
    for (const j of journeysFor(step)) {
      const ctx = makeCtx(carChain, j);
      if (step.model(ctx).options.length > 0) continue;
      const b = blockers(step, ctx);
      assert.ok(b && b.fixes.length >= 1, `${step.id}: no way out of ${JSON.stringify(j.answers)}`);
      for (const f of b.fixes) {
        let alt = ctx;
        for (const c of f.changes) alt = alt.with(c.questionId, c.answerId);
        assert.ok(step.model(alt).options.length > 0, `${step.id}: "${f.sentence}" still matches nothing`);
      }
      // Budget is suggested first only when no single non-budget change would work.
      if (b.fixes[0].changes.some((c) => c.questionId === "budget")) {
        const nonBudget = step.questions
          .filter((q) => q.id !== "budget" && ctx.answered(q.id))
          .some((q) => q.answers.some((a) => step.model(ctx.with(q.id, a.id)).options.length > 0));
        assert.ok(!nonBudget, `${step.id}: budget suggested first but another answer would fix ${JSON.stringify(j.answers)}`);
      }
    }
  }
});
