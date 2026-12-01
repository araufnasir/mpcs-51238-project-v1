// Model specs for step 3 (seats, cargo, AWD, towing, IIHS, reliability, and prices for added models),
// gathered per group by researchers and fact-checked. Merged here so step 3 sees one set.

import type { StepResearch } from "../../types.ts";
import { research as core } from "./specs-core.ts";
import { research as cars } from "./specs-cars.ts";
import { research as big } from "./specs-big.ts";
import { research as suvs } from "./specs-suvs.ts";
import { research as budgetSedans } from "./budget-sedans.ts";
import { research as budgetSmall } from "./budget-small.ts";
import { research as awdOptions } from "./awd-options.ts";
import { research as budgetAwd } from "./budget-awd.ts";

const groups: StepResearch[] = [core, cars, big, suvs, budgetSedans, budgetSmall, budgetAwd, awdOptions];

/** Facts the fact-checker could not confirm stay in their files for the record, but are never used. */
export const failedSpecs = groups.flatMap((g) => g.facts).filter((f) => f.status === "failed");

export const specs: StepResearch = {
  step: "which",
  facts: groups.flatMap((g) => g.facts).filter((f) => f.status !== "failed"),
  dissent: [],
};
