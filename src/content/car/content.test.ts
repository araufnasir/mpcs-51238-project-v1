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
      assert.ok(m.options.length >= 2, `${step.id} needs 2+ options`);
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
      assert.ok(step.research.dissent.some((d) => d.optionId === id), `${step.id} has no dissent for ${id}`);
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
