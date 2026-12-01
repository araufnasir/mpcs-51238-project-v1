// "I'd rather choose something else": a small, always-visible link under the primary button that
// expands inline into one-tap choices for the step's other options. Native <details>, no JS needed.
// Written with createElement (no JSX) so tests can render it directly.

import { createElement as h } from "react";

export const OVERRIDE_LABEL = "I'd rather choose something else";

/** Shared with tests: every tap target here is at least 44 px tall (min-h-11) with at least 8 px between targets. */
export const OVERRIDE_TARGET = "min-h-11";

export function OverrideChoices({
  action,
  id,
  stepId,
  options,
  changeHref,
}: {
  action: (formData: FormData) => void | Promise<void>;
  id: string;
  stepId: string;
  options: { optionId: string; name: string }[];
  /** Where to change answers when this is the only option (e.g. one car fits): the control still appears. */
  changeHref?: string;
}) {
  if (options.length === 0 && !changeHref) return null;
  return h(
    "details",
    { className: "group mt-4", "data-override": stepId },
    h(
      "summary",
      {
        // A 44 px tall tap target (not just the text line), keyboard-focusable, never hover-only.
        className: `inline-flex ${OVERRIDE_TARGET} cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-muted underline decoration-line underline-offset-4 hover:text-ink [&::-webkit-details-marker]:hidden`,
      },
      OVERRIDE_LABEL,
      h("span", { "aria-hidden": true, className: "no-underline group-open:hidden" }, "▸"),
      h("span", { "aria-hidden": true, className: "hidden no-underline group-open:inline" }, "▾"),
    ),
    options.length
      ? h(
          "div",
          { className: "mt-3 flex flex-wrap gap-2" },
          ...options.map((o) =>
            h(
              "form",
              { key: o.optionId, action },
              h("input", { type: "hidden", name: "id", value: id }),
              h("input", { type: "hidden", name: "step", value: stepId }),
              h("input", { type: "hidden", name: "option", value: o.optionId }),
              h(
                "button",
                {
                  className: `inline-flex ${OVERRIDE_TARGET} items-center justify-center rounded-full border border-line bg-paper px-5 text-sm font-medium text-ink transition hover:border-ink/30 motion-reduce:transition-none`,
                },
                o.name,
              ),
            ),
          ),
        )
      : h(
          "div",
          { className: "mt-3" },
          h("p", { className: "text-sm text-muted" }, ONLY_OPTION_TEXT),
          h(
            "a",
            {
              href: changeHref,
              className: `mt-2 inline-flex ${OVERRIDE_TARGET} items-center justify-center rounded-full border border-line bg-paper px-5 text-sm font-medium text-ink transition hover:border-ink/30 motion-reduce:transition-none`,
            },
            "Change my answers",
          ),
        ),
  );
}

export const ONLY_OPTION_TEXT = "It's the only option that fits your answers. Change an answer to see others.";

/** Shown on revisit when the saved choice differs from what the current answers recommend. */
export function overrideNote(chosenName: string): string {
  return `You went with ${chosenName}. That's your call; this is what your current answers point to.`;
}
