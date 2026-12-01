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
  assert.equal(nextQuestion(whether, makeCtx(carChain, j({ "drive-days": "most", transit: "no" }))), undefined);
});

test("step 1 only decides car or no car, from dependence alone", () => {
  assert.deepEqual(whether.allOptionIds, ["car", "nocar"]);
  assert.deepEqual(whether.questions.map((q) => q.id), ["drive-days", "transit"]);
  const needs = verdict(carChain, whether, j({ "drive-days": "most", transit: "no" }));
  assert.equal(needs.leader.optionId, "car");
  assert.equal(needs.confidence, "clear");
  assert.ok(needs.arguments.length >= 1 && needs.arguments.length <= 2);
  const free = verdict(carChain, whether, j({ "drive-days": "few", transit: "yes" }));
  assert.equal(free.leader.optionId, "nocar");
  assert.match(free.leader.name, /transit/);
  assert.match(verdict(carChain, whether, j({ "drive-days": "some", transit: "no" })).leader.name, /Get a car/);
});

test("conflicting answers make it a close call and name both answers", () => {
  const v = verdict(carChain, whether, j({ "drive-days": "most", transit: "yes" }));
  assert.equal(v.confidence, "close");
  assert.match(v.conflict ?? "", /4 or more days a week.*easily get around without one/);
  const w = verdict(carChain, whether, j({ "drive-days": "few", transit: "no" }));
  assert.equal(w.confidence, "close");
  assert.ok(w.conflict);
  assert.equal(verdict(carChain, whether, j({ "drive-days": "most", transit: "no" })).conflict, undefined);
});

test("the flip names an answer that really changes the leader", () => {
  const journey = j({ "drive-days": "some", transit: "partly" });
  const v = verdict(carChain, whether, journey);
  assert.ok(v.flip, "expected a flip");
  const q = whether.questions.find((x) => x.id === v.flip!.questionId)!;
  const aid = q.answers.find((a) => a.ifText === v.flip!.ifText)!.id;
  const flipped = verdict(carChain, whether, { ...journey, answers: { ...journey.answers, [q.id]: aid } });
  assert.equal(flipped.leader.optionId, v.flip!.optionId);
});

test("No car isn't a dead end: it offers 'Explore buying a car anyway' into step 2", () => {
  const free = verdict(carChain, whether, j({ "drive-days": "few", transit: "yes" }));
  assert.deepEqual(whether.secondary!(free.leader.optionId), { label: "Explore buying a car anyway", optionId: "car", next: "when" });
  assert.equal(whether.secondary!("car"), undefined);
  // Before choosing, later steps aren't "not needed"; only an actual No car choice does that.
  assert.ok(roadmap(carChain, j({ "drive-days": "few", transit: "yes" })).slice(1).every((r) => r.status !== "not-needed"));
  assert.equal(roadmap(carChain, j({}, { whether: "car" }))[1].status, "current");
});

test("choosing no car makes the later steps not needed", () => {
  const rows = roadmap(carChain, j({}, { whether: "nocar" }));
  assert.equal(rows[0].status, "done");
  assert.ok(rows.slice(1).every((r) => r.status === "not-needed"));
});

test("sanitizeJourney keeps only known ids and ignores __proto__", () => {
  const raw = JSON.parse(
    '{"chain":"car","version":2,"answers":{"__proto__":{"polluted":1},"drive-days":"most","transit":"bogus","nope":"x"},' +
      '"choices":{"whether":"car","__proto__":"x","when":"never"},"prices":{"__proto__":5,"x":1}}',
  );
  const clean = sanitizeJourney(carChain, raw);
  assert.deepEqual(clean.answers, { "drive-days": "most" });
  assert.deepEqual(clean.choices, { whether: "car" });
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
  const done = j({}, { whether: "car", when: "now", which: "cx5-used", pay: "loan", buy: "cpo" });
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

test("saved journeys: new step 3 answers are accepted, old or malformed ones are dropped", () => {
  const raw = {
    chain: "car",
    version: 2,
    answers: {
      kind: "room", // removed question
      space: "space", // removed question
      charging: "yes", // removed question
      body: "suv",
      needs: "awd+tow",
      priorities: "cost+safety",
      fuel: "rocket", // not an answer
      miles: "low",
    },
    choices: { whether: "buy", which: "rav4" }, // "buy" was removed from step 1
    prices: {},
  };
  const clean = sanitizeJourney(carChain, raw);
  assert.deepEqual(clean.answers, { body: "suv", needs: "awd+tow", priorities: "cost+safety", miles: "low" });
  assert.deepEqual(clean.choices, { which: "rav4" });
  // Chip order is canonical: a reordered or three-pick priority answer isn't valid.
  assert.deepEqual(sanitizeJourney(carChain, { ...raw, answers: { priorities: "safety+cost" } }).answers, {});
  assert.deepEqual(sanitizeJourney(carChain, { ...raw, answers: { priorities: "cost+safety+space" } }).answers, {});
});

test("old saved budget answers from earlier bands are dropped; listing numbers are validated", () => {
  const clean = sanitizeJourney(carChain, {
    chain: "car",
    version: 2,
    answers: { budget: "30to40", body: "suv" },
    choices: {},
    prices: {},
    listing: { price: 9_999_999, year: 1800, mileage: -4, model: "<script>", flags: ["salvage", "bogus", "wire"] },
  });
  assert.deepEqual(clean.answers, { body: "suv" });
  assert.deepEqual(clean.listing, { flags: ["salvage", "wire"] });
  const ok = sanitizeJourney(carChain, {
    chain: "car",
    version: 2,
    answers: {},
    choices: {},
    prices: {},
    listing: { price: 6800.4, year: 2012, mileage: 128500, model: "corolla", flags: [] },
  });
  assert.deepEqual(ok.listing, { flags: [], price: 6800, year: 2012, mileage: 128500, model: "corolla" });
});
