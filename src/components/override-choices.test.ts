import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { carChain } from "../content/car/chain.ts";
import { emptyJourney, makeCtx, roadmap, verdict } from "../lib/engine/engine.ts";
import { readFileSync } from "node:fs";
import { applyChoice } from "../lib/engine/alternatives.ts";
import { canOpen, nextQuestion, rank, visibleAnswers } from "../lib/engine/engine.ts";
import type { Journey } from "../lib/engine/types.ts";
import { ONLY_OPTION_TEXT, OVERRIDE_LABEL, OVERRIDE_TARGET, OverrideChoices, overrideNote } from "./override-choices.ts";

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

/** Walk the whole chain taking each recommendation: a finished plan. */
function finished(): Journey {
  let j: Journey = { ...emptyJourney(), answers: { "drive-days": "most", transit: "no", budget: "20to30", "new-used": "used", body: "suv", needs: "awd" } };
  for (const step of carChain.steps) {
    for (let i = 0; i < 12; i++) {
      const q = nextQuestion(step, makeCtx(carChain, j));
      if (!q) break;
      j = { ...j, answers: { ...j.answers, [q.id]: visibleAnswers(q, makeCtx(carChain, j))[0].id } };
    }
    j = applyChoice(carChain, j, step.id, step.id === "whether" ? "car" : rank(step.model(makeCtx(carChain, j)))[0].optionId);
  }
  return j;
}

const classOf = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}[^>]*class="([^"]*)"`, "g"))].map((m) => m[1].split(" "));

test("override on all five steps (and a one-option verdict): present, a real control, 44 px targets, 8 px apart", () => {
  const journey = finished();
  const cases: { name: string; stepId: string; options: { optionId: string; name: string }[] }[] = carChain.steps.map((step) => {
    const v = verdict(carChain, step, journey);
    return { name: step.id, stepId: step.id, options: v.ranked.filter((r) => r.optionId !== v.leader.optionId) };
  });
  cases.push({ name: "which (only one car fits)", stepId: "which", options: [] });
  assert.equal(cases.length, 6);
  for (const c of cases) {
    const html = renderToStaticMarkup(
      createElement(OverrideChoices, { action: noop, id: "x", stepId: c.stepId, options: c.options, changeHref: `/d/x/${c.stepId}?review=1` }),
    );
    assert.ok(html.startsWith(`<details class="group mt-4" data-override="${c.stepId}">`), `${c.name}: rendered, 16 px below the Choose button`);
    assert.ok(html.includes(`<summary`) && html.includes(OVERRIDE_LABEL.replace("'", "&#x27;")), `${c.name}: a real <summary> control`);
    // The summary itself is the tap target: 44 px tall (min-h-11 = 2.75rem at the default 16 px root), centred text.
    const summary = classOf(html, "summary")[0];
    for (const cls of [OVERRIDE_TARGET, "inline-flex", "items-center", "cursor-pointer"]) assert.ok(summary.includes(cls), `${c.name}: summary has ${cls}`);
    // Never hover-only or hidden on touch: no hiding classes on the control, no hover/group-hover reveal anywhere.
    assert.ok(!summary.some((x) => /^(hidden|invisible|sr-only|opacity-0|pointer-events-none)$/.test(x)), `${c.name}: visible`);
    assert.ok(!/(group-)?hover:(block|inline|flex|visible|opacity-100)/.test(html), `${c.name}: nothing appears only on hover`);
    // Every choice inside is a 44 px button (or link), 8 px apart (gap-2), 12 px below the summary (mt-3).
    const targets = [...classOf(html, "button"), ...classOf(html, "a")];
    assert.ok(targets.length === Math.max(1, c.options.length), `${c.name}: one target per choice`);
    for (const t of targets) assert.ok(t.includes(OVERRIDE_TARGET) && t.includes("inline-flex") && t.includes("items-center"), `${c.name}: 44 px target`);
    if (c.options.length > 1) assert.ok(html.includes('class="mt-3 flex flex-wrap gap-2"'), `${c.name}: 8 px between choices`);
    if (c.options.length === 0) {
      assert.ok(html.includes(ONLY_OPTION_TEXT.replace("'", "&#x27;")) && html.includes(`href="/d/x/which?review=1"`), "only option: says so and links to change answers");
    }
  }
  // 44 px depends on the root font size staying at the browser default.
  const globals = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.ok(!/html\s*\{[^}]*font-size/.test(globals), "root font size untouched, so min-h-11 is 44 px");
});

test("override works from the plan and after Reopen: every step reopens on its verdict, and each choice is accepted", () => {
  const plan = finished();
  const src = readFileSync(new URL("../app/d/[id]/[step]/verdict-screen.tsx", import.meta.url), "utf8");
  // Rendered on every verdict (not inside a step-specific condition), with the change-answers fallback.
  const at = src.indexOf("<OverrideChoices");
  assert.ok(at > 0 && src.slice(at, src.indexOf("/>", at)).includes("changeHref={`/d/${id}/${step.id}?review=1`}"));
  assert.ok(!/\{[^{}]*step\.id\s*===\s*"[a-z]+"[^{}]*\?\s*\(?\s*<OverrideChoices/.test(src), "not limited to one step");
  for (const step of carChain.steps) {
    // "Reopen" goes to /d/<id>/<step>?review=1: the step is open and fully answered, so the verdict (with the override) shows.
    assert.ok(canOpen(carChain, plan, step.id), `${step.id} can be reopened`);
    assert.equal(nextQuestion(step, makeCtx(carChain, plan)), undefined, `${step.id} reopens on its verdict`);
    const v = verdict(carChain, step, plan);
    for (const o of v.ranked.filter((r) => r.optionId !== v.leader.optionId)) {
      // What the choose action checks: the option is one this step shows now. Then it records it and recomputes later steps.
      assert.ok(step.model(makeCtx(carChain, plan)).options.some((x) => x.id === o.optionId), `${step.id}: ${o.optionId} accepted`);
      const after = applyChoice(carChain, plan, step.id, o.optionId);
      assert.equal(after.choices[step.id], o.optionId, `${step.id}: ${o.optionId} recorded`);
      assert.deepEqual(after.answers, plan.answers, "answers kept");
    }
  }
});
