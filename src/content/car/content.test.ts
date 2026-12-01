// Rules every piece of car content must follow. These run over the real content.

import { test } from "node:test";
import assert from "node:assert/strict";
import { carChain } from "./chain.ts";
import { allQuestions, blockers, chainFacts, citedFactIds, isShipped, leaderOf, makeCtx, stepQuestions, visibleAnswers } from "../../lib/engine/engine.ts";
import { sanitizeJourney } from "../../lib/engine/journey.ts";
import { VERSIONS as VERSIONS_ALL, BUDGET_CAP as CAPS, spendFor, awdStatus } from "./steps/which.ts";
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
      if (needs.includes("awd")) assert.notEqual(awdStatus(v).kind, "none", `${o.id} has no AWD, standard or optional`);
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
        // Only answers the screen would actually offer here count.
        const leaders = new Set(visibleAnswers(q, ctx).map((a) => leaderOf(step, ctx.with(q.id, a.id))));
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

test("step 5 uses step 3's new-or-used answer instead of asking again", async () => {
  const buy = carChain.steps.find((s) => s.id === "buy")!;
  assert.ok(!buy.questions.some((q) => /new or used/i.test(q.prompt)), "step 5 must not ask new vs used");
  for (const j of journeysFor(buy)) {
    const ctx = makeCtx(carChain, j);
    const ids = buy.model(ctx).options.map((o) => o.id);
    const chosen = j.choices.which ? VERSIONS_ALL.find((v) => v.id === j.choices.which) : undefined;
    const used = chosen ? chosen.used : ctx.answer("new-used") === "used";
    if (used) {
      const { cpoCheck } = await import("./steps/which.ts");
      const expect = cpoCheck(j.choices.which).eligible ? ["cpo", "dealer", "private"] : ["dealer", "private"];
      assert.deepEqual(ids.sort(), expect);
    }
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

test("truck + AWD now returns trucks, with the 4WD option labelled and costed", () => {
  const which = carChain.steps.find((s) => s.id === "which")!;
  const answers = { budget: "over30", "new-used": "new", body: "truck", needs: "awd", priorities: "cost+safety", miles: "high" };
  const ctx = makeCtx(carChain, { ...emptyJourney(), answers, choices: { whether: "car" as const } });
  const m = which.model(ctx);
  assert.ok(m.options.length > 0, "trucks are shown");
  for (const o of m.options) {
    const v = VERSIONS_ALL.find((x) => x.id === o.id)!;
    assert.equal(v.model.body, "truck");
    const awd = awdStatus(v);
    assert.notEqual(awd.kind, "none");
    const why = m.cells[o.id].price.why;
    if (awd.kind === "option") {
      if (awd.cost !== undefined) {
        assert.ok(why.includes(`4WD is an option, +$${awd.cost.toLocaleString("en-US")}`), why);
        const shown = why.match(/\$([\d,]+)/)![1];
        const total = m.numbers.find((n) => n.id === `${o.id}-total`)!;
        assert.ok(total.formula.startsWith(`$${shown} price`), "the 4WD cost is in the price used for the total");
      } else assert.match(why, /4WD available, price not verified/);
    }
  }
});

test("the blocker flow still works for an impossible combination: electric minivan", () => {
  const which = carChain.steps.find((s) => s.id === "which")!;
  const answers = { budget: "over30", "new-used": "new", body: "minivan", fuel: "ev", priorities: "cost+space", miles: "typical" };
  const journey = { ...emptyJourney(), answers, choices: { whether: "car" as const } };
  const ctx = makeCtx(carChain, journey);
  assert.equal(which.model(ctx).options.length, 0);
  const b = blockers(which, ctx)!;
  assert.ok(b.fixes.length >= 1 && b.fixes.length <= 2);
  assert.match(b.headline, /Minivan \+ Electric/);
  assert.notEqual(b.fixes[0].changes[0].questionId, "budget");
  for (const f of b.fixes) {
    const relaxed = sanitizeJourney(carChain, {
      ...journey,
      answers: { ...journey.answers, ...Object.fromEntries(f.changes.map((c) => [c.questionId, c.answerId])) },
    });
    const changed = new Set(f.changes.map((c) => c.questionId));
    for (const [k, v] of Object.entries(answers)) if (!changed.has(k)) assert.equal(relaxed.answers[k], v, `kept ${k}`);
    assert.ok(which.model(makeCtx(carChain, relaxed)).options.length > 0, `"${f.sentence}" finds cars`);
  }
});

test("budgets under $10k skip new-or-used and say why; no car is shown above budget minus the reserve", () => {
  const which = carChain.steps.find((s) => s.id === "which")!;
  for (const budget of ["under5", "5to10"]) {
    const ctx = makeCtx(carChain, { ...emptyJourney(), answers: { budget } });
    assert.ok(!stepQuestions(which, ctx).some((q) => q.id === "new-used"), `${budget} still asks new or used`);
    assert.match(which.questions.find((q) => q.id === "body")!.note!(ctx)!, /Under \$10,000 means used/);
    assert.ok(which.model(ctx).options.every((o) => VERSIONS_ALL.find((v) => v.id === o.id)!.used));
  }
  for (const budget of ["10to20", "20to30", "over30", "unsure"]) {
    const ctx = makeCtx(carChain, { ...emptyJourney(), answers: { budget } });
    assert.ok(stepQuestions(which, ctx).some((q) => q.id === "new-used"), `${budget} should ask new or used`);
    assert.equal(which.questions.find((q) => q.id === "body")!.note!(ctx), undefined);
  }
  for (const j of journeysFor(which)) {
    const ctx = makeCtx(carChain, j);
    const cap = CAPS[ctx.answer("budget")];
    for (const o of which.model(ctx).options) {
      const v = VERSIONS_ALL.find((x) => x.id === o.id)!;
      assert.ok(spendFor(v, ctx) <= cap, `${o.id} costs ${spendFor(v, ctx)} with the reserve, over ${cap}`);
    }
  }
});

test("when reliability is a priority but not scored, the verdict says so and names the cars", () => {
  const which = carChain.steps.find((s) => s.id === "which")!;
  const hit = journeysFor(which)
    .map((j) => ({ ...j, answers: { ...j.answers, priorities: "cost+reliability" } }))
    .map((j) => which.model(makeCtx(carChain, j)))
    .find((m) => m.options.length > 1 && !m.criteria.some((c) => c.id === "reliability"));
  assert.ok(hit, "some shortlist lacks reliability data");
  assert.match(hit!.notice ?? "", /Reliability isn't scored: no sourced rating for the /);
  const named = hit!.notice!.match(/rating for the (.+?)\./)![1];
  assert.ok(hit!.options.some((o) => named.includes(o.name)));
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

test("under $10k, AWD for snow has answers: cars with AWD standard", () => {
  const which = carChain.steps.find((s) => s.id === "which")!;
  const m = which.model(makeCtx(carChain, { ...emptyJourney(), answers: { budget: "5to10", needs: "awd" } }));
  assert.ok(m.options.length >= 2, "AWD cars under $10k");
  for (const o of m.options) {
    const v = VERSIONS_ALL.find((x) => x.id === o.id)!;
    assert.equal(v.tier, "budget");
    assert.equal(awdStatus(v).kind, "standard");
  }
});

test("certified pre-owned never appears for an ineligible year or mileage, or an unverified maker", async () => {
  const { cpoCheck } = await import("./steps/which.ts");
  const { maybeFact: mf } = await import("./facts.ts");
  const buy = carChain.steps.find((s) => s.id === "buy")!;
  for (const v of VERSIONS_ALL.filter((x) => x.used)) {
    const ctx = makeCtx(carChain, { ...emptyJourney(), choices: { whether: "car" as const, which: v.id } });
    const offered = buy.model(ctx).options.some((o) => o.id === "cpo");
    const check = cpoCheck(v.id);
    assert.equal(offered, check.eligible, `${v.id}: offered ${offered} but eligible ${check.eligible}`);
    if (offered) {
      const make = (check as { make: string }).make;
      const age = 2026 - v.year!;
      assert.ok(age <= mf(`cpo-${make}-max-years`)!, `${v.id} too old`);
      assert.ok(age * mf("kbb-miles-per-driver")! <= mf(`cpo-${make}-max-miles`)!, `${v.id} too many miles`);
    } else {
      assert.ok(buy.model(ctx).notice, `${v.id}: says why CPO isn't offered`);
    }
  }
  // The reported bug: a 2013 Elantra is never offered CPO.
  const ctx = makeCtx(carChain, { ...emptyJourney(), choices: { whether: "car" as const, which: "b-elantra-2013" } });
  assert.ok(!buy.model(ctx).options.some((o) => o.id === "cpo"));
});

test("the plan's cost block matches tco.ts inputs and loanPayment", async () => {
  const { planCost } = await import("./tco.ts");
  const { loanPayment, totalInterest } = await import("../../lib/engine/math.ts");
  const { ownership } = await import("./steps/which.ts");
  let checked = 0;
  for (const which of ["corolla", "cx5-used", "b-forester-2012", "f150", "model-y"]) {
    for (const pay of ["loan", "cash", "lease"]) {
      const samples: Record<string, string>[] = [
        { credit: "good", down: "average" },
        { credit: "unsure", down: "none", needs: "awd" },
        { credit: "low", down: "fifth", miles: "high" },
      ];
      for (const answers of samples) {
        const ctx = makeCtx(carChain, { ...emptyJourney(), answers, choices: { whether: "car" as const, which, pay } });
        const c = planCost(ctx);
        const own = ownership(which, ctx);
        if (!own) continue;
        assert.ok(c, `${which} ${pay} has a cost block`);
        assert.equal(c!.price.value, own.basePrice);
        assert.equal(c!.reserve, own.used ? 1000 : 0);
        const expected5 = 5 * own.fuelPerYear + (own.upkeepPerYear !== undefined ? 5 * own.upkeepPerYear : 0) + (own.awd?.cost ?? 0);
        assert.ok(Math.abs(c!.fiveYear.total - expected5) < 0.01);
        if (c!.payment.kind === "loan") {
          const l = c!.payment;
          assert.equal(l.amount, Math.max(0, own.price - l.down));
          assert.equal(l.monthly, loanPayment(l.amount, l.apr, l.months));
          assert.equal(l.totalInterest, totalInterest(l.amount, l.apr, l.months));
          assert.equal(l.months, 60);
        }
        checked++;
      }
    }
  }
  assert.ok(checked >= 30, `checked ${checked}`);
});

test("Find it links: allowlisted https hosts, encoded values from validated data, nothing else", async () => {
  const { findLinks } = await import("./find.ts");
  const { allowedHost, ALLOWED_HOSTS } = await import("../../lib/outbound.ts");
  const used = new Set<string>();
  for (const v of VERSIONS_ALL) {
    for (const budget of ["5to10", "10to20", "over30", "unsure"]) {
      const ctx = makeCtx(carChain, { ...emptyJourney(), answers: { budget }, choices: { whether: "car" as const, which: v.id } });
      for (const l of findLinks(ctx)) {
        const u = new URL(l.href);
        assert.equal(u.protocol, "https:");
        assert.ok(allowedHost(u.hostname), `${v.id}: ${u.hostname} not allowed`);
        used.add(u.hostname);
        assert.equal(u.username + u.password, "");
        assert.ok(![...u.searchParams.keys()].some((k) => /^(utm_|aff|ref|tag|clickid)/i.test(k)), `${l.href} has tracking`);
        for (const [k, val] of u.searchParams) {
          assert.match(k, /^[a-z_\[\]]+$/, `unexpected key ${k}`);
          assert.match(val, /^[a-z0-9-]+$/, `${k}=${val} isn't a plain validated value`);
        }
        const cap = CAPS[budget];
        const max = u.searchParams.get("list_price_max");
        if (max) assert.equal(Number(max), cap - (v.used ? 1000 : 0));
      }
    }
  }
  // The allowlist is exactly the hosts we link to: nothing allowed that no link needs.
  assert.deepEqual([...used].sort(), [...ALLOWED_HOSTS].sort());
  // Hostile or unknown input can't produce links: the journey sanitizer drops it before it gets here.
  const hostile = sanitizeJourney(carChain, {
    chain: "car",
    version: 2,
    answers: { budget: "5to10" },
    choices: { whether: "car", which: 'corolla"><script>&makes[]=evil#@evil.example' },
    prices: {},
    listing: { model: "evil.example", flags: [] },
  });
  assert.equal(hostile.choices.which, undefined);
  assert.deepEqual(findLinks(makeCtx(carChain, hostile)), []);
  // Pasted-listing data never feeds links: same links with or without a listing.
  const base = { ...emptyJourney(), answers: { budget: "5to10" }, choices: { whether: "car" as const, which: "b-corolla-2012" } };
  const withListing = { ...base, listing: { price: 1, year: 2012, model: "civic", flags: [] as never[] } };
  assert.deepEqual(findLinks(makeCtx(carChain, base)), findLinks(makeCtx(carChain, withListing)));
});

test("old saved journeys still load: unknown fields, removed answers and bad URLs are dropped", () => {
  const old = sanitizeJourney(carChain, {
    chain: "car",
    version: 2,
    answers: { "drive-days": "most", kind: "room", budget: "over40", priorities: "cost+safety" },
    choices: { whether: "buy", which: "rav4", pay: "loan" },
    prices: { rav4: 31000 },
    listingUrl: "javascript:alert(1)",
    extra: { anything: true },
  });
  assert.deepEqual(old.answers, { "drive-days": "most", priorities: "cost+safety" });
  assert.deepEqual(old.choices, { which: "rav4", pay: "loan" });
  assert.equal(old.listingUrl, undefined);
  assert.equal(Object.hasOwn(old, "extra"), false);
  const ok = sanitizeJourney(carChain, { ...old, listingUrl: "https://www.cars.com/vehicledetail/abc/" });
  assert.equal(ok.listingUrl, "https://www.cars.com/vehicledetail/abc/");
});
