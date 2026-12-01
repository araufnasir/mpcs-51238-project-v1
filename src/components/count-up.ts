// A dollar figure that counts up once on load, in CSS only (see .ww-count in globals.css). The real,
// formatted figure is always the element's text in the server-rendered HTML; the CSS counter only
// overlays it while counting and ends on the same value. Written without JSX so tests can render it.

import { createElement as h, type CSSProperties } from "react";
import { usd } from "../lib/engine/math.ts";

/** How the CSS counter splits a figure: thousands and the rest. Figures of $1M or more aren't animated. */
export function countParts(value: number): { k: number; r: number; small: boolean } | null {
  const v = Math.round(value);
  if (!Number.isFinite(v) || v < 0 || v >= 1_000_000) return null;
  return { k: Math.floor(v / 1000), r: v % 1000, small: v < 1000 };
}

/** What the counter shows when it finishes: must equal usd(value). */
export function countFinal(value: number): string | null {
  const p = countParts(value);
  if (!p) return null;
  return p.small ? `$${p.r}` : `$${p.k},${String(p.r).padStart(3, "0")}`;
}

export function CountUp({ value }: { value: number }) {
  const p = countParts(value);
  if (!p) return h("span", { className: "tabular-nums" }, usd(value));
  return h(
    "span",
    {
      className: `ww-count${p.small ? " ww-count-small" : ""}`,
      style: { "--ww-k": p.k, "--ww-r": p.r } as CSSProperties,
      "data-value": Math.round(value),
    },
    h("span", null, usd(value)),
  );
}
