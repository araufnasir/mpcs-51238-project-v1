import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { carChain } from "../content/car/chain.ts";
import {
  CHIPS,
  COMING_NEXT,
  DEFAULT_LINE,
  NOT_BUILT,
  PLACEHOLDER,
  routeLine,
  STEPS,
  UNSUPPORTED,
} from "../content/landing.ts";
import { emptyJourney, getStep, makeCtx, nextQuestion, verdict, visibleAnswers } from "../lib/engine/engine.ts";
import { sanitizeJourney } from "../lib/engine/journey.ts";
import type { Journey } from "../lib/engine/types.ts";
import { Landing } from "./landing.ts";

const lineAction = async () => {};
const carAction = async () => {};
const Submit = ({ children }: { className: string; children: ReactNode }) => children;

type El = ReactElement<Record<string, unknown>>;
function walk(node: ReactNode, out: El[] = []): El[] {
  if (Array.isArray(node)) node.forEach((n) => walk(n, out));
  else if (isValidElement(node)) {
    const el = node as El;
    out.push(el);
    walk(el.props.children as ReactNode, out);
  }
  return out;
}
const text = (node: ReactNode): string =>
  Array.isArray(node) ? node.map(text).join(" ") : isValidElement(node) ? text((node as El).props.children as ReactNode) : node == null || typeof node === "boolean" ? "" : String(node);

const render = (unsupported = false) => Landing({ lineAction, carAction, unsupported, q: "", Submit });

/** What a journey started with this title looks like: saved, reloaded, and step 1 answered through to a verdict. */
function journeyWorks(title: string) {
  assert.ok(title.length > 0 && title.length <= 200);
  let journey: Journey = sanitizeJourney(carChain, emptyJourney());
  const step = getStep(carChain, "whether")!;
  for (let i = 0; i < 10; i++) {
    const q = nextQuestion(step, makeCtx(carChain, journey));
    if (!q) break;
    const a = visibleAnswers(q, makeCtx(carChain, journey))[0];
    journey = sanitizeJourney(carChain, { ...journey, answers: { ...journey.answers, [q.id]: a.id } });
  }
  assert.ok(verdict(carChain, step, journey).leader.optionId, `${title}: step 1 reaches a verdict`);
}

/** Every form on the page, with the line it would submit. Typed text for the box: empty, and the placeholder's example. */
function startsOf(tree: ReactNode) {
  const forms = walk(tree).filter((e) => e.type === "form");
  return forms.map((f) => {
    const kids = walk(f.props.children as ReactNode);
    const hidden = kids.find((k) => k.type === "input" && k.props.type === "hidden" && k.props.name === "line");
    const typed = kids.find((k) => k.type === "input" && k.props.name === "line" && k.props.type !== "hidden");
    const buttons = kids.filter((k) => k.type === "button" || k.type === Submit);
    return { form: f, hidden: hidden?.props.value as string | undefined, typed: !!typed, buttons, label: text(buttons) };
  });
}

test("landing: one Start button; it and every chip start a car journey that works", () => {
  const starts = startsOf(render());
  const start = starts.filter((s) => s.label === "Start");
  assert.equal(start.length, 1, "exactly one Start button");
  assert.equal(start[0].form.props.action, lineAction);
  for (const typed of ["", "   ", PLACEHOLDER.replace(/^e\.g\. /, "")]) {
    const r = routeLine(typed);
    assert.ok(r.ok, `Start with "${typed}" starts the journey`);
    journeyWorks(r.title);
  }
  assert.equal((routeLine("") as { title: string }).title, DEFAULT_LINE);

  const chips = starts.filter((s) => s.hidden !== undefined);
  assert.deepEqual(chips.map((c) => c.hidden), [...CHIPS]);
  for (const c of chips) {
    assert.equal(c.form.props.action, lineAction);
    assert.equal(c.label, c.hidden, "the chip shows what it submits");
    const r = routeLine(c.hidden);
    assert.ok(r.ok && r.title === c.hidden, `${c.hidden} starts the car journey`);
    journeyWorks(r.title);
  }
});

test("landing: an unsupported topic gets the plain cars-only message and a way into the car journey", () => {
  for (const line of ["Should I take this job offer?", "Rent or buy a home", "Is grad school worth it?", ...COMING_NEXT]) {
    assert.equal(routeLine(line).ok, false, `${line} is not supported`);
  }
  assert.equal(UNSUPPORTED.title, "Which Way covers cars right now. Other decisions are next.");
  const tree = render(true);
  const status = walk(tree).find((e) => e.props.role === "status");
  assert.ok(status && text(status).includes(UNSUPPORTED.title));
  const car = startsOf(tree).filter((s) => s.form.props.action === carAction);
  assert.equal(car.length, 1);
  assert.equal(car[0].label, UNSUPPORTED.action);
  journeyWorks(DEFAULT_LINE); // startCar with no line uses the default title
});

test("landing: nothing clickable leads nowhere; coming-next cards are plain text", () => {
  for (const unsupported of [false, true]) {
    const els = walk(render(unsupported));
    // No links of any kind, no click handlers: every interactive element is a button inside a start form.
    for (const e of els) {
      assert.notEqual(e.type, "a");
      assert.ok(!("href" in e.props) && !("onClick" in e.props), "no hrefs or click handlers");
    }
    const starts = startsOf(els[0]);
    const inForms = new Set(starts.flatMap((s) => s.buttons));
    const allButtons = els.filter((e) => e.type === "button" || e.type === Submit);
    assert.equal(allButtons.length, inForms.size, "every button sits in a form");
    for (const s of starts) {
      assert.ok(s.form.props.action === lineAction || s.form.props.action === carAction, "every form starts a journey");
      assert.equal(s.buttons.length, 1);
    }
    const next = els.find((e) => e.type === "ul")!;
    const cards = walk(next.props.children as ReactNode).filter((e) => e.type === "li");
    assert.deepEqual(cards.map((c) => text(c)), COMING_NEXT.map((c) => `${c} ${NOT_BUILT}`));
    for (const c of cards) {
      assert.ok(walk(c.props.children as ReactNode).every((k) => !["a", "button", "form", "input"].includes(String(k.type))));
    }
    assert.ok(!els.some((e) => e.type === "input" && e.props.type === "email"), "no email collection");
  }
});

test("landing: the five steps match the car chain's roadmap", () => {
  assert.deepEqual(STEPS.map((s) => s.id), carChain.steps.map((s) => s.id));
  for (const s of STEPS) assert.ok(s.line.length <= 45, `${s.name}: keep it short`);
});
