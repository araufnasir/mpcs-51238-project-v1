import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { carChain } from "../content/car/chain.ts";
import { findLinks } from "../content/car/find.ts";
import { bodyAnswerIllustration, illustrationFor } from "../content/car/illustration.ts";
import { VERSIONS } from "../content/car/steps/which.ts";
import { planCost } from "../content/car/tco.ts";
import { applyChoice } from "../lib/engine/alternatives.ts";
import { emptyJourney, getStep, makeCtx, nextQuestion, rank, visibleAnswers } from "../lib/engine/engine.ts";
import { usd } from "../lib/engine/math.ts";
import type { Journey } from "../lib/engine/types.ts";
import { BODY_KINDS, BodyIcon, bodyAlt } from "./body-icon.ts";
import { countFinal, countParts, CountUp } from "./count-up.ts";

const ROOT = new URL("../", import.meta.url).pathname;
const css = readFileSync(join(ROOT, "app/motion.css"), "utf8");
const globals = readFileSync(join(ROOT, "app/globals.css"), "utf8");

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
    if (!m.options.length) throw new Error(`${step.id}: no result`);
    j = applyChoice(carChain, j, step.id, step.id === "whether" ? "car" : rank(m)[0].optionId);
  }
  return j;
}

test("illustrations: every body style (and no car) has one, with alt text, under 3 KB, no images or text", () => {
  const body = getStep(carChain, "which")!.questions.find((q) => q.id === "body")!;
  for (const a of body.answers) assert.ok(bodyAnswerIllustration(a.id), `${a.id} has an illustration`);
  for (const v of VERSIONS) assert.ok(illustrationFor("which", v.id), `${v.id} has an illustration`);
  assert.equal(illustrationFor("whether", "nocar"), "transit");
  for (const kind of BODY_KINDS) {
    const svg = renderToStaticMarkup(createElement(BodyIcon, { kind }));
    assert.ok(Buffer.byteLength(svg) < 3072, `${kind}: ${Buffer.byteLength(svg)} bytes`);
    assert.match(svg, /^<svg[^>]* role="img"/);
    assert.ok(svg.includes(`aria-label="${bodyAlt(kind)}"`) && svg.includes(`<title>${bodyAlt(kind)}</title>`));
    assert.ok(bodyAlt(kind).length > 10);
    assert.ok(!/<(image|text|use|foreignObject)\b|href=|url\(/i.test(svg), `${kind}: drawn shapes only`);
    assert.match(svg, /currentColor/, "takes the surrounding color");
  }
});

/** The CSS rules inside one @media block, found by matching braces. */
function mediaBlock(query: string): string {
  const start = css.indexOf(`@media (${query})`);
  assert.ok(start >= 0, `${query} block exists`);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error("unbalanced");
}

const srcFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? srcFiles(p) : /\.(tsx?|css)$/.test(f) && !f.endsWith(".test.ts") ? [p] : [];
  });

test("motion: every animation is in the no-preference block and switched off under reduced motion", () => {
  const on = mediaBlock("prefers-reduced-motion: no-preference");
  const off = mediaBlock("prefers-reduced-motion: reduce");
  const outside = css.replace(on, "").replace(off, "");
  assert.ok(!/(^|[\s;{])animation(-name)?\s*:/m.test(outside), "no animation outside the no-preference block");

  // Every class that animates is listed in the reduce block with animation: none.
  const animated = [...on.matchAll(/([^{}]+)\{[^{}]*\banimation\s*:/g)].map((m) => m[1].trim().split(/\s*,\s*/)).flat();
  assert.ok(animated.length >= 6, `found ${animated.length}`);
  const offRule = off.match(/([^{}]+)\{\s*animation:\s*none\s*!important;?\s*\}/);
  assert.ok(offRule, "reduce block sets animation: none");
  const offSelectors = offRule[1].split(",").map((x) => x.trim().replace(/^@media[^{]*\{\s*/, ""));
  for (const sel of animated) assert.ok(offSelectors.includes(sel.replace(/^@media[^{]*\{\s*/, "")), `${sel} is switched off`);
  assert.match(off, /transition-duration:\s*0s\s*!important/, "transitions off too");

  // Played once, at most 600 ms including delay (the stagger index is never above 4).
  assert.ok(!/infinite|alternate|iteration-count/.test(css), "no loops");
  const maxIndex = Math.max(
    ...srcFiles(ROOT).flatMap((f) => [...readFileSync(f, "utf8").matchAll(/(?:rise|"--ww-i": )\((\d+)\)|"--ww-i": (\d+)/g)].map((m) => Number(m[1] ?? m[2]))),
  );
  assert.ok(maxIndex >= 3 && maxIndex <= 4, `stagger index ${maxIndex}`);
  for (const block of on.matchAll(/\{([^{}]*\banimation\s*:[^{}]*)\}/g)) {
    const body = block[1];
    const dur = Number(body.match(/animation:\s*[\w-]+\s+(\d+)ms/)![1]);
    const fixed = Number(body.match(/animation-delay:\s*(\d+)ms/)?.[1] ?? 0);
    const per = Number(body.match(/var\(--ww-i, 0\) \* (\d+)ms/)?.[1] ?? 0);
    assert.ok(dur <= 600, `${body.trim().slice(0, 60)}: each animation lasts at most 600 ms (${dur})`);
    assert.ok(dur + fixed + per * maxIndex <= 900, `${body.trim().slice(0, 60)}: the whole sequence ends by 900 ms (${dur + fixed + per * maxIndex})`);
  }

  // Keyframes animate only properties that can't shift layout.
  for (const k of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g)) {
    for (const prop of k[2].matchAll(/([\w-]+)\s*:/g)) {
      assert.ok(["opacity", "transform", "stroke-dashoffset", "visibility", "--ww-k", "--ww-r"].includes(prop[1]), `${k[1]} animates ${prop[1]}`);
    }
  }

  // No Tailwind animations (pulse, ping, bounce, spin) anywhere; transitions in shared classes respect reduced motion.
  for (const f of srcFiles(ROOT)) assert.ok(!/\banimate-(pulse|ping|bounce|spin)\b/.test(readFileSync(f, "utf8")), `${f}: no looping animations`);
  const ui = readFileSync(join(ROOT, "lib/ui.ts"), "utf8");
  for (const line of ui.split("\n").filter((l) => /\btransition\b/.test(l))) assert.match(line, /motion-reduce:transition-none/);
});

test("Find it: links that open a home page say 'Open <site>' then what to search for; filtered links don't", () => {
  let search = 0;
  let filtered = 0;
  for (const v of VERSIONS) {
    for (const budget of ["5to10", "10to20", "over30"]) {
      const ctx = makeCtx(carChain, { ...emptyJourney(), answers: { budget }, choices: { whether: "car", which: v.id } });
      for (const l of findLinks(ctx)) {
        const home = new URL(l.href).pathname === "/" || l.href.includes("/marketplace/category/vehicles");
        if (l.kind === "search") {
          search++;
          assert.ok(home, `${l.label} opens a home or category page`);
          assert.match(l.label, /^Open /);
          assert.match(l.hint ?? "", /^then (search for: .+|look for "inventory" and choose the .+)\.$/);
        } else {
          assert.ok(!home || l.kind === "page", `${l.label}: a home page must be a search link`);
          assert.ok(!/then search for/.test(l.hint ?? ""), `${l.label} has a verified page`);
          assert.doesNotMatch(l.label, /^Open /);
          if (l.kind === "filtered") filtered++;
        }
      }
    }
  }
  assert.ok(search > 0 && filtered > 0);
  const elantra = VERSIONS.find((v) => v.model.id === "elantra" && v.used && v.year === 2023)!;
  assert.ok(elantra, "a 2023 used Elantra is tracked");
  const ctx = makeCtx(carChain, { ...emptyJourney(), answers: { budget: "20to30" }, choices: { whether: "car", which: elantra.id } });
  const gurus = findLinks(ctx).find((l) => l.label === "Open CarGurus")!;
  assert.match(gurus.hint!, /^then search for: Hyundai Elantra, 2023/);
  assert.match(readFileSync(join(ROOT, "components/find-it.tsx"), "utf8"), /l\.kind === "search" \? ", "/);
});

test("count-up: the final counted figure equals the computed value and is in the server HTML", () => {
  for (const n of [0, 7, 99, 999, 1000, 1001, 12045, 37507, 999999]) {
    assert.equal(countFinal(n), usd(n), `${n}`);
    const html = renderToStaticMarkup(createElement(CountUp, { value: n }));
    assert.ok(html.includes(`>${usd(n)}</span>`), `${n}: final value in the HTML`);
    const p = countParts(n)!;
    assert.ok(html.includes(`--ww-k:${p.k}`) && html.includes(`--ww-r:${p.r}`));
    assert.equal(p.k * 1000 + p.r, n);
  }
  assert.equal(countParts(1_000_000), null, "not animated, shown as is");
  assert.ok(renderToStaticMarkup(createElement(CountUp, { value: 1_250_000 })).includes(usd(1_250_000)));

  // Every figure in real cost blocks counts to exactly the computed value; the price matches Show my work.
  let checked = 0;
  for (const budget of ["5to10", "10to20", "20to30", "over30"]) {
    for (const body of ["sedan", "suv", "any"]) {
      let plan: Journey;
      try {
        plan = finish({ "drive-days": "most", transit: "no", budget, body, needs: "none", priorities: "cost+reliability" });
      } catch {
        continue;
      }
      const ctx = makeCtx(carChain, plan);
      const cost = planCost(ctx)!;
      const p = cost.payment;
      const figures = [
        cost.price.value,
        cost.fiveYear.total,
        ...(cost.reserve ? [cost.reserve] : []),
        ...(cost.awd?.cost !== undefined ? [cost.awd.cost] : []),
        ...(p.kind === "loan" ? [p.down, p.amount, p.monthly, p.totalInterest] : p.kind === "lease" ? [p.monthly, p.total] : []),
      ];
      for (const f of figures) assert.equal(countFinal(f) ?? usd(f), usd(f));
      const work = getStep(carChain, "which")!.model(ctx).cells[plan.choices.which!].price;
      assert.ok(work.why.includes(usd(cost.price.value)), `price ${usd(cost.price.value)} matches Show my work: ${work.why}`);
      checked++;
    }
  }
  assert.ok(checked >= 5, `checked ${checked} plans`);
});

test("motion: animations are defined for normal motion, not only under the reduced-motion query", () => {
  const on = mediaBlock("prefers-reduced-motion: no-preference");
  const off = mediaBlock("prefers-reduced-motion: reduce");
  // Every motion class the app uses has a real animation (a keyframe name and a duration) for normal motion.
  const used = new Set(
    srcFiles(ROOT).flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\bww-(rise|card|slide|grow|draw|count)\b/g)].map((m) => `ww-${m[1]}`)),
  );
  assert.ok(used.size >= 6, `classes in use: ${[...used].join(", ")}`);
  const keyframes = new Set([...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]));
  for (const cls of used) {
    const rule = on.match(new RegExp(`\\.${cls}(?:\\s*>\\s*span|::after)?\\s*\\{[^}]*animation:\\s*([\\w-]+)\\s+(\\d+)ms`));
    assert.ok(rule, `.${cls} animates under prefers-reduced-motion: no-preference`);
    assert.ok(keyframes.has(rule[1]), `.${cls} uses @keyframes ${rule[1]}, which exists`);
    assert.ok(Number(rule[2]) >= 250, `.${cls} lasts long enough to see (${rule[2]} ms)`);
  }
  // The reduced-motion block only ever switches animation off.
  for (const m of off.matchAll(/animation(?:-name)?\s*:\s*([^;]+);/g)) assert.match(m[1], /^none\b/, `reduce block sets ${m[1]}`);
  // Regression guard for the dev-server bug: motion lives in motion.css, which has no Tailwind directives, so the
  // @tailwindcss/turbopack loader passes it through and next dev hot-reloads it. globals.css holds no motion.
  assert.ok(!/@(import|reference|theme|variant|config|plugin|apply|tailwind)\b/.test(css), "motion.css bypasses the Tailwind loader");
  assert.ok(!/@keyframes|animation\s*:/.test(globals), "no motion in globals.css");
  assert.match(readFileSync(join(ROOT, "app/layout.tsx"), "utf8"), /import "\.\/motion\.css";/);
});
