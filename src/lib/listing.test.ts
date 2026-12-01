import { test } from "node:test";
import assert from "node:assert/strict";
import { compareToAverage, inRange, LISTING_FLAGS, MAX_LISTING, parseListing, sellerQuestions } from "./listing.ts";

const models = { corolla: /\bcorolla\b/i, civic: /\bcivic\b/i };

test("empty, missing and oversize text is rejected", () => {
  assert.equal(parseListing("").ok, false);
  assert.equal(parseListing("   \n ").ok, false);
  assert.equal(parseListing(undefined).ok, false);
  assert.equal(parseListing(42).ok, false);
  assert.equal(parseListing("a".repeat(MAX_LISTING)).ok, true);
  const huge = parseListing("a".repeat(MAX_LISTING + 1));
  assert.equal(huge.ok, false);
});

test("extracts price, year, mileage and model from ordinary listings", () => {
  const r = parseListing("2012 Toyota Corolla LE, 128,500 miles, clean title. Asking $6,800 OBO.", models);
  assert.ok(r.ok);
  assert.deepEqual(r.facts, { price: 6800, year: 2012, mileage: 128500, model: "corolla", flags: [] });
  const k = parseListing("Honda Civic 2011 - 140k mi - $5.5k", models);
  assert.ok(k.ok);
  assert.equal(k.facts.price, 5500);
  assert.equal(k.facts.mileage, 140000);
  assert.equal(k.facts.model, "civic");
});

test("hostile text stays inert: HTML and script are just characters, never in the output", () => {
  const r = parseListing('<script>alert(1)</script><img src=x onerror=alert(2)> 2013 Corolla $7,000 "><b>salvage</b>', models);
  assert.ok(r.ok);
  const out = JSON.stringify(r.facts);
  assert.ok(!/[<>]|script|onerror|alert/i.test(out), out);
  assert.equal(r.facts.price, 7000);
  assert.ok(r.facts.flags.includes("salvage"));
  // Only numbers, a known model id and known flags ever come out.
  for (const f of r.facts.flags) assert.ok(LISTING_FLAGS.includes(f));
  assert.ok(r.facts.model === undefined || r.facts.model in models);
});

test("extracted numbers outside sane limits are dropped, not guessed", () => {
  const r = parseListing("1955 classic, 9,999,999 miles, $5", models);
  assert.ok(r.ok);
  assert.equal(r.facts.year, undefined);
  assert.equal(r.facts.mileage, undefined);
  assert.equal(r.facts.price, undefined);
  assert.equal(inRange(250_000, "price"), undefined);
  assert.equal(inRange(-1, "mileage"), undefined);
  assert.equal(inRange(2012.4, "year"), 2012);
  assert.equal(inRange(Number.NaN, "year"), undefined);
  assert.equal(inRange("8000", "price"), undefined);
});

test("each red flag is detected", () => {
  const cases: [string, string][] = [
    ["salvage", "Salvage title, runs great"],
    ["rebuilt", "Rebuilt title after minor accident"],
    ["lien", "Still has a lien with my bank"],
    ["no-title", "No title but I have the registration"],
    ["pressure", "Must go today!!"],
    ["deposit", "Send a $200 deposit to hold it"],
    ["gift-card", "Payment by gift cards only"],
    ["wire", "Western Union or wire transfer"],
    ["no-viewing", "I'm overseas so shipping only through escrow"],
  ];
  for (const [flag, text] of cases) {
    const r = parseListing(text);
    assert.ok(r.ok && r.facts.flags.includes(flag as never), `${flag} not found in "${text}"`);
  }
  assert.deepEqual((parseListing("Clean title, one owner, can meet anytime") as { facts: { flags: string[] } }).facts.flags, []);
  // "far below" comes from the price comparison, not the words.
  assert.deepEqual(compareToAverage(4000, 8000), { result: "below", farBelow: true });
  assert.deepEqual(compareToAverage(7500, 8000), { result: "within", farBelow: false });
  assert.deepEqual(compareToAverage(9800, 8000), { result: "above", farBelow: false });
});

test("questions to ask follow the flags, then the always-ask ones", () => {
  const q = sellerQuestions(["wire", "no-title"]);
  assert.match(q[0], /bank/);
  assert.match(q[1], /title/);
  assert.ok(q.length <= 6);
});
