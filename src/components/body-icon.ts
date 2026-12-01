// Original, generic body-style silhouettes (side views facing right), drawn for Which Way. No maker's
// shapes, logos or wordmarks. One stroke weight, currentColor with a light tint, so they take the
// surrounding text color (accent or muted). Written with createElement (no JSX) so tests can render them.

import { createElement as h } from "react";

export type BodyKind = "sedan" | "hatchback" | "suv" | "truck" | "minivan" | "any" | "transit";

type Shape = { alt: string; body: string; wheels: [number, number][]; r?: number; extra?: string };

const SHAPES: Record<BodyKind, Shape> = {
  sedan: {
    alt: "A sedan, drawn as a simple side view",
    body: "M4 24v-4c0-2 1.5-3.4 4-3.8l9-1.6 7-5.4c1-.8 2.4-1.2 3.8-1.2h11.4c1.6 0 3 .6 4 1.7l5 5.3 7.6 1.4c2.3.4 3.2 1.8 3.2 3.6v4z",
    extra: "M24.5 14.6h25.5",
    wheels: [[16, 24], [48, 24]],
  },
  hatchback: {
    alt: "A hatchback, drawn as a simple side view",
    body: "M8 24v-7c0-1.4.6-2.7 1.7-3.4l9-5.6c1.2-.8 2.6-1.2 4-1.2h12.6c1.6 0 3 .6 4 1.7l5.2 5.6 7.3 1.3c2.2.4 3.2 1.8 3.2 3.6v5z",
    extra: "M10 14.2h34",
    wheels: [[18, 24], [46, 24]],
  },
  suv: {
    alt: "An SUV or crossover, drawn as a simple side view",
    body: "M4 24V12c0-2.2 1.8-4 4-4h31c1.6 0 3 .7 4 1.9l4.6 5.1 8.2 1.5c2.2.4 3.2 1.9 3.2 3.7V24z",
    extra: "M4 15.2h42",
    wheels: [[16, 24], [48, 24]],
    r: 5,
  },
  truck: {
    alt: "A pickup truck, drawn as a simple side view",
    body: "M4 24v-9h26V9c0-1.7 1.3-3 3-3h9.4c1.4 0 2.6.6 3.4 1.7L50 14l7 1.2c2 .4 3 1.8 3 3.6V24z",
    extra: "M30 15h17",
    wheels: [[15, 24], [49, 24]],
    r: 5,
  },
  minivan: {
    alt: "A minivan, drawn as a simple side view",
    body: "M4 24V11c0-2.2 1.8-4 4-4h32c1.4 0 2.8.6 3.8 1.6L52 15l5 1c1.9.4 3 1.8 3 3.6V24z",
    extra: "M4 14.6h43M30 8v16",
    wheels: [[15, 24], [49, 24]],
  },
  any: {
    alt: "A car seen from the front, for any body style",
    body: "M16 26v-9l5-8.4c.6-1 1.6-1.6 2.8-1.6h16.4c1.2 0 2.2.6 2.8 1.6L48 17v9z",
    extra: "M17 17h30M20 21.5h4M40 21.5h4",
    wheels: [[20, 27], [44, 27]],
    r: 2.5,
  },
  transit: {
    alt: "A city bus, for getting around without a car",
    body: "M4 24V9c0-1.7 1.3-3 3-3h50c1.7 0 3 1.3 3 3v15z",
    extra: "M9 10h8v6H9zM21 10h8v6h-8zM33 10h8v6h-8zM46 10h9v14",
    wheels: [[16, 24], [48, 24]],
  },
};

export const BODY_KINDS = Object.keys(SHAPES) as BodyKind[];

export function bodyAlt(kind: BodyKind): string {
  return SHAPES[kind].alt;
}

export function BodyIcon({ kind, className = "h-8 w-16 text-accent" }: { kind: BodyKind; className?: string }) {
  const s = SHAPES[kind];
  const r = s.r ?? 4;
  return h(
    "svg",
    {
      viewBox: "0 0 64 32",
      role: "img",
      "aria-label": s.alt,
      className,
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.5,
      strokeLinejoin: "round",
      strokeLinecap: "round",
      "data-body": kind,
    },
    h("title", null, s.alt),
    h("path", { d: s.body, fill: "currentColor", fillOpacity: 0.12 }),
    s.extra ? h("path", { d: s.extra }) : null,
    ...s.wheels.map(([cx, cy]) => h("circle", { key: `${cx}`, cx, cy, r, fill: "var(--paper)" })),
  );
}
