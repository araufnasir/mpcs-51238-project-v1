// Rules every piece of car content must follow. These run over the real content.

import { test } from "node:test";
import assert from "node:assert/strict";
import { carChain } from "./chain.ts";
import { allQuestions, chainFacts, citedFactIds, isShipped, leaderOf, makeCtx, stepQuestions } from "../../lib/engine/engine.ts";
import { emptyJourney } from "../../lib/engine/engine.ts";
import type { Journey, StepSpec } from "../../lib/engine/types.ts";

const built = carChain.steps.filter((s) => s.built);
const questions = allQuestions(carChain);

/** Every journey over the questions and earlier choices a step depends on (small enough to enumerate). */
function journeysFor(step: StepSpec): Journey[] {
  const qids = [...step.questions.map((q) => q.id), ...step.uses];
  const earlier = carChain.steps.filter((s) => s.n < step.n && s.built);
  let out: Journey[] = [emptyJourney()];
  for (const qid of qids) {
    const q = questions.get(qid)!;
    out = out.flatMap((j) => q.answers.map((a) => ({ ...j, answers: { ...j.answers, [qid]: a.id } })));
  }
  for (const s of earlier) {
    out = out.flatMap((j) => s.allOptionIds.map((o) => ({ ...j, choices: { ...j.choices, [s.id]: o } })));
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
      assert.ok(m.options.length >= 2 || m.empty, `${step.id} needs 2+ options or an "empty" message`);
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

test("each step asks 2-4 questions", () => {
  for (const step of built) {
    assert.ok(step.questions.length >= 2 && step.questions.length <= 4, `${step.id} asks ${step.questions.length}`);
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

test("step 3 never shortlists a car over budget, and says so when it falls back", async () => {
  const { shortlist, BUDGET_CAP, VERSIONS } = await import("./steps/which.ts");
  const which = carChain.steps.find((s) => s.id === "which")!;
  for (const j of journeysFor(which)) {
    const ctx = makeCtx(carChain, j);
    const cap = BUDGET_CAP[ctx.answer("budget")];
    const list = shortlist(ctx);
    for (const v of list.versions) {
      const m = which.model(ctx);
      const total = m.numbers.find((n) => n.id === `${v.id}-total`);
      assert.ok(total, `${v.id} has a total`);
      const price = which.priceInputs!(ctx).find((p) => p.id === v.id)!.listed;
      assert.ok(price <= cap, `${v.id} at ${price} is over the ${cap} budget`);
    }
    if (ctx.answer("new-used") === "new" && list.versions.some((v) => v.used)) {
      assert.match(list.notice ?? "", /No new/, "falling back to used must be said plainly");
    }
  }
  // Under $20k no new car fits: the shortlist is used, with a notice.
  const j = { ...emptyJourney(), answers: { budget: "under20", "new-used": "new", kind: "small" } };
  const list = shortlist(makeCtx(carChain, j));
  assert.ok(list.versions.length >= 2 && list.versions.every((v) => v.used));
  assert.ok(list.notice);
  // A price you enter counts too: quote the Elantra above budget and it drops out.
  const j2 = { ...j, prices: { "elantra-used": 25_000 } };
  assert.ok(!shortlist(makeCtx(carChain, j2)).versions.some((v) => v.id === "elantra-used"));
  assert.ok(VERSIONS.length === 18);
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
