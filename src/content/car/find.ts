// "Find it": outbound search links for the chosen car. Built only from validated model data (a version
// id looked up in VERSIONS, never anything the person typed or pasted), only for allowlisted hosts, with
// every value encoded by buildUrl. Formats come from fetching real examples on 2026-12-01; where a
// site's filter format couldn't be verified, we link to its plain search page and say what to type.

import { buildUrl } from "../../lib/outbound.ts";
import type { Ctx } from "../../lib/engine/types.ts";
import { BUDGET_CAP, cpoCheck, makeOf, REPAIR_RESERVE, VERSIONS } from "./steps/which.ts";

/**
 * `search`: the link opens a site's home or category page (no verified filter), so the label says
 * "Open <site>" and the hint says what to type next ("then search for: ..."). `filtered` and `page`
 * links open a verified search or the right page directly.
 */
export type FindLink = { label: string; href: string; hint?: string; kind: "filtered" | "page" | "search" };

const MAKE_LABEL: Record<string, string> = {
  toyota: "Toyota", honda: "Honda", hyundai: "Hyundai", mazda: "Mazda", subaru: "Subaru",
  kia: "Kia", ford: "Ford", chevrolet: "Chevrolet", tesla: "Tesla",
};

/**
 * Cars.com's filtered search was verified (Toyota Corolla 2011-2013 under $9,000 returned a matching
 * page). Its model slug is "<make>-<model>", lowercase. Only single-word model names are used here;
 * models with spaces or hyphens (CR-V, F-150, Model 3...) get the plain search instead.
 */
const CARS_COM_MODEL: Record<string, string> = {
  corolla: "corolla", civic: "civic", camry: "camry", accord: "accord", elantra: "elantra", prius: "prius",
  fit: "fit", impreza: "impreza", forester: "forester", outback: "outback", tucson: "tucson",
  telluride: "telluride", pilot: "pilot", odyssey: "odyssey", sienna: "sienna", carnival: "carnival",
  tacoma: "tacoma", maverick: "maverick",
};

/** Official new-inventory or dealer-locator pages that loaded when fetched. Others get the maker's site. */
const NEW_INVENTORY: Record<string, { host: string; path: string }> = {
  hyundai: { host: "www.hyundaiusa.com", path: "/us/en/inventory-search" },
  subaru: { host: "www.subaru.com", path: "/vehicles/local-inventory.html" },
  kia: { host: "www.kia.com", path: "/us/en/inventory/landing" },
  ford: { host: "www.ford.com", path: "/dealerships/" },
  mazda: { host: "www.mazdausa.com", path: "/shopping-tools/inventory" },
};
const MAKER_SITE: Record<string, string> = {
  toyota: "www.toyota.com", honda: "automobiles.honda.com", chevrolet: "www.chevrolet.com", tesla: "www.tesla.com",
};

/** Official CPO search pages that loaded, for makers whose CPO rules we could verify. */
const CPO_SEARCH: Record<string, { host: string; path: string }> = {
  kia: { host: "www.kia.com", path: "/us/en/cpo/inventory/landing" },
  ford: { host: "www.ford.com", path: "/used/" },
};

export const FIND_DISCLAIMER = "Search for this model near you. We don't track live listings, so availability and prices will differ.";

export function findLinks(ctx: Ctx): FindLink[] {
  const v = VERSIONS.find((x) => x.id === ctx.choice("which"));
  if (!v) return [];
  const make = makeOf(v.model.id);
  if (!make) return [];
  const makeName = MAKE_LABEL[make];
  const modelName = v.model.name.startsWith(makeName) ? v.model.name.slice(makeName.length).trim() : v.model.name;
  const cap = BUDGET_CAP[ctx.answer("budget")];
  const maxPrice = Number.isFinite(cap) ? cap - (v.used ? REPAIR_RESERVE : 0) : undefined;
  const typeThis = `${makeName} ${modelName}${v.year ? `, ${v.year}` : ""}${maxPrice ? `, up to $${maxPrice.toLocaleString("en-US")}` : ""}`;
  const links: FindLink[] = [];

  if (!v.used) {
    const inv = NEW_INVENTORY[make];
    links.push(
      inv
        ? { label: `${makeName} inventory`, href: buildUrl(inv.host, inv.path), hint: `Choose the ${modelName} and your ZIP code.`, kind: "page" }
        : { label: `Open ${makeName}'s site`, href: buildUrl(MAKER_SITE[make], "/"), hint: `then look for "inventory" and choose the ${modelName}.`, kind: "search" },
    );
    return links;
  }

  const slug = CARS_COM_MODEL[v.model.id];
  links.push(
    slug && v.year
      ? {
          label: "Cars.com",
          href: buildUrl("www.cars.com", "/shopping/results/", {
            stock_type: "used",
            "makes[]": make,
            "models[]": `${make}-${slug}`,
            year_min: v.year,
            year_max: v.year,
            list_price_max: maxPrice,
            maximum_distance: "all",
          }),
          kind: "filtered",
        }
      : { label: "Open Cars.com", href: buildUrl("www.cars.com", "/"), hint: `then search for: ${typeThis}.`, kind: "search" },
  );
  links.push({ label: "Open CarGurus", href: buildUrl("www.cargurus.com", "/"), hint: `then search for: ${typeThis}.`, kind: "search" });
  if (maxPrice !== undefined && maxPrice <= 10_000 - REPAIR_RESERVE) {
    links.push({
      label: "Open Facebook Marketplace (vehicles)",
      href: buildUrl("www.facebook.com", "/marketplace/category/vehicles"),
      hint: `then search for: ${typeThis}. Meet in person and pay at your bank.`,
      kind: "search",
    });
  } else {
    links.push({ label: "Open Autotrader", href: buildUrl("www.autotrader.com", "/"), hint: `then search for: ${typeThis}.`, kind: "search" });
  }
  if (cpoCheck(v.id).eligible && CPO_SEARCH[make]) {
    const c = CPO_SEARCH[make];
    links.push({ label: `${makeName} certified pre-owned`, href: buildUrl(c.host, c.path), hint: `Choose the ${modelName}.`, kind: "page" });
  }
  return links;
}
