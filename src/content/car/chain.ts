// The car chain: five steps in order. A step whose facts aren't all verified shows "Coming next".

import type { Chain } from "../../lib/engine/types.ts";
import { whether } from "./steps/whether.ts";
import { pay } from "./steps/pay.ts";
import { buy } from "./steps/buy.ts";
import { when } from "./steps/when.ts";
import { VERSIONS, which } from "./steps/which.ts";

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
  matches: (line) => KEYWORDS.test(line),
};
