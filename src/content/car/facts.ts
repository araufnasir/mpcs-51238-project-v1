// Numeric lookup across all car research files, so step code cites facts by id
// and never hard-codes a researched number.

import { research as whether } from "./research/whether.ts";
import { research as when } from "./research/when.ts";
import { research as which } from "./research/which.ts";
import { research as pay } from "./research/pay.ts";
import { research as buy } from "./research/buy.ts";
import { specs } from "./research/specs.ts";

const all = new Map([whether, when, which, pay, buy, specs].flatMap((r) => r.facts.map((f) => [f.id, f] as const)));

export function fact(id: string): number {
  const f = all.get(id);
  if (!f || typeof f.value !== "number") throw new Error(`Fact ${id} is missing or has no value`);
  return f.value;
}

/** Like fact(), but undefined if the fact doesn't exist (for optional inputs like a destination fee). */
export function maybeFact(id: string): number | undefined {
  const f = all.get(id);
  return f && typeof f.value === "number" ? f.value : undefined;
}
