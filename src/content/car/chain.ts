// The car chain: five steps in order. A step whose facts aren't all verified shows "Coming next".

import type { Chain } from "../../lib/engine/types.ts";
import { whether } from "./steps/whether.ts";
import { pay } from "./steps/pay.ts";
import { buy } from "./steps/buy.ts";
import { when } from "./steps/when.ts";
import { BUDGET_MODELS, MODELS, VERSIONS, which } from "./steps/which.ts";

const KEYWORDS =
  /\b(car|cars|vehicle|auto|automobile|lease|leasing|suv|sedan|truck|hatchback|minivan|ev|evs|electric car|hybrid|drive|driving|dealer|dealership|corolla|civic|rav4|tesla|honda|toyota|hyundai|mazda|chevy|chevrolet)\b/i;

export const carChain: Chain = {
  id: "car",
  name: "Getting a car",
  steps: [
    whether,
    when,
    which,
    pay,
    buy,
  ],
  priceable: VERSIONS.map((v) => v.id),
  listingModels: [...new Set([...MODELS, ...BUDGET_MODELS].map((m) => m.id))],
  planNext: (ctx, name) => {
    if (ctx.choice("whether") === "nocar") return whether.nextStep("nocar", ctx);
    const car = name("which") ?? "car you picked";
    const pay = ctx.choice("pay");
    const quotes =
      `Get written out-the-door quotes on the ${car}` +
      (pay === "loan" ? ", with a loan pre-approval in hand" : pay === "lease" ? ", with the mileage limit and per-mile fee in writing" : "") +
      ", then work through your checklist before you sign.";
    return ctx.choice("when") === "wait" ? `Put a date six months out to come back. When you're ready: ${quotes[0].toLowerCase()}${quotes.slice(1)}` : quotes;
  },
  matches: (line) => KEYWORDS.test(line),
};
