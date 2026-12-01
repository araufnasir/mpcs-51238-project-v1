// The car chain: five steps in order. Steps not built yet are placeholders that show "Coming next".

import type { Chain, StepSpec } from "../../lib/engine/types.ts";
import type { StepId, StepResearch } from "../types.ts";
import { research as whenResearch } from "./research/when.ts";
import { research as whichResearch } from "./research/which.ts";
import { whether } from "./steps/whether.ts";
import { pay } from "./steps/pay.ts";
import { buy } from "./steps/buy.ts";

function placeholder(research: StepResearch, n: number, short: string, title: string, goal: string): StepSpec {
  const id: StepId = research.step;
  return {
    id,
    built: false,
    n,
    short,
    title,
    goal,
    allOptionIds: [],
    questions: [],
    uses: [],
    needed: (ctx) => ctx.choice("whether") !== "nocar",
    model: () => ({ options: [], criteria: [], cells: {}, numbers: [] }),
    optionBlurb: {},
    nextStep: () => "",
    research,
  };
}

const KEYWORDS =
  /\b(car|cars|vehicle|auto|automobile|lease|leasing|suv|sedan|truck|hatchback|minivan|ev|evs|electric car|hybrid|drive|driving|dealer|dealership|corolla|civic|rav4|tesla|honda|toyota|hyundai|mazda|chevy|chevrolet)\b/i;

export const carChain: Chain = {
  id: "car",
  name: "Getting a car",
  steps: [
    whether,
    placeholder(whenResearch, 2, "When", "When should you get it?", "Decide whether to get it now, soon, or wait."),
    placeholder(whichResearch, 3, "Which", "Which car fits you?", "Pick a model by 5-year cost, not sticker price."),
    pay,
    buy,
  ],
  priceable: [],
  matches: (line) => KEYWORDS.test(line),
};
