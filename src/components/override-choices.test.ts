import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { carChain } from "../content/car/chain.ts";
import { emptyJourney, makeCtx, roadmap, verdict } from "../lib/engine/engine.ts";
import { OVERRIDE_LABEL, OverrideChoices, overrideNote } from "./override-choices.ts";

const noop = () => {};

test("every step's verdict renders the override control with the other options as one-tap choices", () => {
  const journey = { ...emptyJourney(), choices: { whether: "buy" as const, which: "cx5-used" } };
  for (const step of carChain.steps) {
    const v = verdict(carChain, step, journey);
    const others = v.ranked.filter((r) => r.optionId !== v.leader.optionId);
    assert.ok(others.length >= 1, `${step.id} has alternatives`);
    const html = renderToStaticMarkup(
      createElement(OverrideChoices, { action: noop, id: "x", stepId: step.id, options: others }),
    );
    assert.ok(html.includes(OVERRIDE_LABEL.replace("'", "&#x27;")), `${step.id} shows the override link`);
    assert.ok(html.startsWith("<details"), `${step.id} override is a closed inline expander`);
    assert.ok(!html.includes("<details open"), `${step.id} override starts closed`);
    for (const o of others) {
      assert.ok(html.includes(`value="${o.optionId}"`), `${step.id} offers ${o.optionId}`);
      assert.ok(html.includes(o.name.replace("&", "&amp;")), `${step.id} labels ${o.name}`);
    }
    assert.ok(!html.includes(`value="${v.leader.optionId}"`), `${step.id} doesn't repeat the recommendation`);
  }
});

test("an overridden choice is recorded and carries forward: lease in step 1 is checked against a loan in step 4", () => {
  // Answers that make "buy" the recommendation in step 1...
  const answers = { "drive-days": "most", transit: "no", miles: "typical", "keep-years": "long" };
  const whether = carChain.steps[0];
  assert.equal(verdict(carChain, whether, { ...emptyJourney(), answers }).leader.optionId, "buy");
  // ...but the person goes with lease.
  const journey = { ...emptyJourney(), answers, choices: { whether: "lease" as const } };
  assert.equal(roadmap(carChain, journey)[0].choice, "lease");
  const pay = carChain.steps.find((s) => s.id === "pay")!;
  const ids = pay.model(makeCtx(carChain, journey)).options.map((o) => o.id);
  assert.deepEqual(ids, ["lease", "loan"]);
  // On revisit, step 1 still recommends buy and says the choice was theirs.
  const v = verdict(carChain, whether, journey);
  assert.equal(v.leader.optionId, "buy");
  assert.equal(
    overrideNote("Lease a car"),
    "You went with Lease a car. That's your call; this is what your current answers point to.",
  );
});
