// "I'd rather choose something else": a small, always-visible link under the primary button that
// expands inline into one-tap choices for the step's other options. Native <details>, no JS needed.
// Written with createElement (no JSX) so tests can render it directly.

import { createElement as h } from "react";

export const OVERRIDE_LABEL = "I'd rather choose something else";

export function OverrideChoices({
  action,
  id,
  stepId,
  options,
}: {
  action: (formData: FormData) => void | Promise<void>;
  id: string;
  stepId: string;
  options: { optionId: string; name: string }[];
}) {
  if (options.length === 0) return null;
  return h(
    "details",
    { className: "mt-4", "data-override": stepId },
    h(
      "summary",
      { className: "cursor-pointer text-sm font-medium text-muted underline decoration-line underline-offset-4 hover:text-ink" },
      OVERRIDE_LABEL,
    ),
    h(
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
              className:
                "inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-paper px-5 text-sm font-medium text-ink transition hover:border-ink/30",
            },
            o.name,
          ),
        ),
      ),
    ),
  );
}

/** Shown on revisit when the saved choice differs from what the current answers recommend. */
export function overrideNote(chosenName: string): string {
  return `You went with ${chosenName}. That's your call; this is what your current answers point to.`;
}
