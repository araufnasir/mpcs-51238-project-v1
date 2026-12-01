// The landing page body. Written with createElement (no JSX) so tests can render it and check that
// every clickable element starts a working journey. Server actions and the submit button are passed in.

import { createElement as h, type ComponentType, type CSSProperties, type ReactNode } from "react";
import {
  CHIPS,
  COMING_NEXT,
  HEADLINE,
  INTRO,
  MAX_LINE,
  NOT_BUILT,
  PLACEHOLDER,
  STEPS,
  UNSUPPORTED,
} from "../content/landing.ts";
import { btn, eyebrow, h1, input } from "../lib/ui.ts";

type Action = (formData: FormData) => void | Promise<void>;
type Submit = ComponentType<{ className: string; pendingText?: string; children: ReactNode }>;

/** Staggered rise on load (CSS only; off under reduced motion). */
const rise = (i: number) => ({ className: "ww-rise", style: { "--ww-i": i } as CSSProperties });

const chip =
  "rounded-full border border-line px-4 py-2 text-sm text-muted transition hover:border-ink/30 hover:text-ink";

export function Landing({
  lineAction,
  carAction,
  unsupported,
  q,
  Submit,
}: {
  lineAction: Action;
  carAction: Action;
  unsupported: boolean;
  q: string;
  Submit: Submit;
}) {
  return h(
    "div",
    { className: "mx-auto w-full max-w-3xl px-5 py-10 sm:py-16" },
    h("div", rise(0), h("p", { className: eyebrow }, "Which Way"), h("h1", { className: `${h1} mt-3` }, HEADLINE)),
    h("p", { ...rise(1), className: "ww-rise mt-4 max-w-2xl text-lg leading-relaxed text-muted" }, INTRO),

    // One Start button. The box is optional: it titles the journey, and tells you if a topic isn't covered.
    h(
      "form",
      { action: lineAction, ...rise(2), className: "ww-rise mt-8 flex flex-col gap-3 sm:flex-row", "data-start": "line" },
      h("label", { htmlFor: "line", className: "sr-only" }, "What you're deciding, in one line (optional)"),
      h("input", {
        id: "line",
        name: "line",
        maxLength: MAX_LINE,
        defaultValue: q,
        placeholder: PLACEHOLDER,
        className: `${input} sm:flex-1`,
        autoComplete: "off",
      }),
      h(Submit, { className: `${btn.primary} sm:px-8`, pendingText: "Starting…", children: "Start" }),
    ),

    unsupported
      ? h(
          "div",
          { role: "status", className: "mt-5 rounded-3xl border border-line bg-stone p-5", "data-unsupported": "" },
          h("p", { className: "font-medium" }, UNSUPPORTED.title),
          h(
            "form",
            { action: carAction, className: "mt-4", "data-start": "car" },
            h(Submit, { className: btn.secondary, pendingText: "Starting…", children: UNSUPPORTED.action }),
          ),
        )
      : h(
          "div",
          { ...rise(3), className: "ww-rise mt-4 flex flex-wrap gap-2" },
          ...CHIPS.map((c) =>
            h(
              "form",
              { key: c, action: lineAction, "data-start": "chip" },
              h("input", { type: "hidden", name: "line", value: c }),
              h("button", { className: chip }, c),
            ),
          ),
        ),

    h(
      "section",
      { ...rise(4), className: "ww-rise mt-10 border-t border-line pt-6", "aria-labelledby": "steps" },
      h("h2", { id: "steps", className: eyebrow }, "The five steps"),
      h(
        "ol",
        { className: "mt-4 grid gap-4 sm:grid-cols-5 sm:gap-5" },
        ...STEPS.map((s, i) =>
          h(
            "li",
            { key: s.id, className: "flex gap-3 sm:block" },
            h("span", { className: "font-serif text-2xl leading-none text-accent" }, String(i + 1)),
            h(
              "div",
              { className: "sm:mt-2" },
              h("p", { className: "font-medium" }, s.name),
              h("p", { className: "text-sm leading-snug text-muted" }, s.line),
            ),
          ),
        ),
      ),
    ),

    h(
      "section",
      { className: "mt-10", "aria-labelledby": "next" },
      h("h2", { id: "next", className: eyebrow }, "Coming next"),
      h(
        "ul",
        { className: "mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" },
        ...COMING_NEXT.map((c) =>
          h(
            "li",
            { key: c, className: "rounded-2xl border border-dashed border-line p-4 text-muted" },
            h("p", { className: "text-sm font-medium" }, c),
            h("p", { className: "mt-1 text-xs" }, NOT_BUILT),
          ),
        ),
      ),
    ),
  );
}
