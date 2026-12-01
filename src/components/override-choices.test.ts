import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { carChain } from "../content/car/chain.ts";
import { emptyJourney, makeCtx, roadmap, verdict } from "../lib/engine/engine.ts";
import { OVERRIDE_LABEL, OverrideChoices, overrideNote } from "./override-choices.ts";

const noop = () => {};

test("every step's verdict renders the override control with the other options as one-tap choices", () => {
  const journey = { ...emptyJourney(), choices: { whether: "car" as const, which: "cx5-used" } };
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

test("an overridden choice is recorded and carries forward", () => {
  const whether = carChain.steps[0];
  // Answers that recommend "No car"...
  const answers = { "drive-days": "few", transit: "yes" };
  assert.equal(verdict(carChain, whether, { ...emptyJourney(), answers }).leader.optionId, "nocar");
  // ...but the person goes with "Get a car": steps 2-5 open up, step 2 is next.
  const journey = { ...emptyJourney(), answers, choices: { whether: "car" as const } };
  const rows = roadmap(carChain, journey);
  assert.equal(rows[0].choice, "car");
  assert.equal(rows[1].status, "current");
  assert.ok(rows.slice(1).every((r) => r.status !== "not-needed"));
  // On revisit, step 1 still recommends No car and says the choice was theirs.
  assert.equal(verdict(carChain, whether, journey).leader.optionId, "nocar");
  assert.equal(
    overrideNote("Get a car"),
    "You went with Get a car. That's your call; this is what your current answers point to.",
  );
  // Overriding step 4 to Lease carries into step 5's checklist (lease mileage terms).
  const buy = carChain.steps.find((s) => s.id === "buy")!;
  const leased = { ...journey, choices: { ...journey.choices, which: "cx5", pay: "lease" as const } };
  const items = buy.checklist!("dealer", makeCtx(carChain, leased)).map((c) => c.text);
  assert.ok(items.some((t) => /mileage limit/.test(t)));
});
