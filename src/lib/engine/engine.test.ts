import { test } from "node:test";
import assert from "node:assert/strict";
import { carChain } from "../../content/car/chain.ts";
import { emptyJourney, makeCtx, nextQuestion, roadmap, verdict } from "./engine.ts";
import { sanitizeJourney } from "./journey.ts";
import { amountsToRatings, loanPayment } from "./math.ts";
import type { Journey } from "./types.ts";

const whether = carChain.steps[0];
const j = (answers: Record<string, string>, choices: Journey["choices"] = {}): Journey => ({
  ...emptyJourney(),
  answers,
  choices,
});

test("questions are asked in order, one at a time, and skipped once answered", () => {
  assert.equal(nextQuestion(whether, makeCtx(carChain, emptyJourney()))?.id, "drive-days");
  assert.equal(nextQuestion(whether, makeCtx(carChain, j({ "drive-days": "most" })))?.id, "transit");
  const all = j({ "drive-days": "most", transit: "no", miles: "typical", "keep-years": "mid" });
  assert.equal(nextQuestion(whether, makeCtx(carChain, all)), undefined);
});

test("someone who drives daily without transit is told to buy, with arguments and a flip", () => {
  const v = verdict(carChain, whether, j({ "drive-days": "most", transit: "no", miles: "typical", "keep-years": "long" }));
  assert.equal(v.leader.optionId, "buy");
  assert.ok(v.arguments.length >= 1 && v.arguments.length <= 3);
  assert.ok(v.counter && v.counter.text.length > 0);
  assert.ok(v.numbers.every((n) => Number.isFinite(n.value)));
});

test("a rare driver with good transit is told no car", () => {
  const v = verdict(carChain, whether, j({ "drive-days": "few", transit: "yes", miles: "low", "keep-years": "mid" }));
  assert.equal(v.leader.optionId, "nocar");
});

test("confidence is a close call within 5 points, else a clear lead", () => {
  const v = verdict(carChain, whether, j({ "drive-days": "most", transit: "no", miles: "typical", "keep-years": "long" }));
  assert.equal(v.confidence, v.margin <= 5 ? "close" : "clear");
});

test("the flip names an answer that really changes the leader", () => {
  const journey = j({ "drive-days": "most", transit: "no", miles: "low", "keep-years": "short" });
  const v = verdict(carChain, whether, journey);
  assert.ok(v.flip, "expected a flip");
  const flipped = verdict(carChain, whether, { ...journey, answers: { ...journey.answers, [v.flip!.questionId]: v.flip!.ifText ? findAnswer(v.flip!.questionId, v.flip!.ifText) : "" } });
  assert.equal(flipped.leader.optionId, v.flip!.optionId);
});

function findAnswer(qid: string, ifText: string): string {
  return whether.questions.find((q) => q.id === qid)!.answers.find((a) => a.ifText === ifText)!.id;
}

test("choosing no car makes the later steps not needed", () => {
  const rows = roadmap(carChain, j({}, { whether: "nocar" }));
  assert.equal(rows[0].status, "done");
  assert.ok(rows.slice(1).every((r) => r.status === "not-needed"));
});

test("sanitizeJourney keeps only known ids and ignores __proto__", () => {
  const raw = JSON.parse(
    '{"chain":"car","version":2,"answers":{"__proto__":{"polluted":1},"drive-days":"most","transit":"bogus","nope":"x"},' +
      '"choices":{"whether":"buy","__proto__":"x","when":"never"},"prices":{"__proto__":5,"x":1}}',
  );
  const clean = sanitizeJourney(carChain, raw);
  assert.deepEqual(clean.answers, { "drive-days": "most" });
  assert.deepEqual(clean.choices, { whether: "buy" });
  assert.deepEqual(clean.prices, {});
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.deepEqual(sanitizeJourney(carChain, "junk"), emptyJourney());
});

test("money math", () => {
  assert.equal(Math.round(loanPayment(30000, 6, 60)), 580);
  assert.equal(loanPayment(12000, 0, 12), 1000);
  assert.deepEqual(amountsToRatings({ a: 100, b: 200, c: 1000 }), { a: 5, b: 2.5, c: 1 });
});

test("a finished journey has no current step and a single next action naming the car", () => {
  const done = j({}, { whether: "buy", when: "now", which: "cx5-used", pay: "loan", buy: "cpo" });
  const rows = roadmap(carChain, done);
  assert.ok(rows.every((r) => r.status === "done"));
  const ctx = makeCtx(carChain, done);
  const which = carChain.steps.find((s) => s.id === "which")!;
  const next = carChain.planNext(ctx, (s) => (s === "which" ? which.optionName!(ctx.choice("which")!) : undefined));
  assert.match(next, /Mazda CX-5 \(2023, used\)/);
  assert.match(next, /pre-approval/);
  const noCar = carChain.planNext(makeCtx(carChain, j({}, { whether: "nocar" })), () => undefined);
  assert.match(noCar, /car-free/);
});
