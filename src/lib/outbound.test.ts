import { test } from "node:test";
import assert from "node:assert/strict";
import { ALLOWED_HOSTS, allowedHost, buildUrl, MAX_LISTING_URL, validateListingUrl } from "./outbound.ts";

test("listing URL: accepts https on an allowed domain", () => {
  assert.equal(
    validateListingUrl("https://www.cargurus.com/Cars/inventorylisting/viewDetailsFilterViewInventoryListing.action?id=123"),
    "https://www.cargurus.com/Cars/inventorylisting/viewDetailsFilterViewInventoryListing.action?id=123",
  );
  assert.ok(validateListingUrl("https://www.facebook.com/marketplace/item/123456/"));
  assert.ok(validateListingUrl("  https://www.cars.com/vehicledetail/abc/  "));
});

test("listing URL: rejects javascript:, data:, http, other domains, lookalikes and oversize input", () => {
  for (const bad of [
    "javascript:alert(1)",
    "JAVASCRIPT:alert(document.cookie)",
    "data:text/html,<script>alert(1)</script>",
    "http://www.cargurus.com/x",
    "https://evil.example/x",
    "https://cargurus.com.evil.example/x",
    "https://evilcargurus.com/x",
    "https://l.facebook.com/l.php?u=https%3A%2F%2Fevil.example",
    "https://cargurus.com/x",
    "https://evil.www.cars.com/x",
    "https://www.cars.com./x",
    "https://www.cargurus.com@evil.example/x",
    "https://user:pass@www.cargurus.com/x",
    "https://www.cargurus.com:8443/x",
    "//www.cargurus.com/x",
    "www.cargurus.com/x",
    "https://www.cargurus.com/x y",
    "https://www.cargurus.com/\u0000x",
    "",
    42,
    null,
    `https://www.cargurus.com/${"a".repeat(MAX_LISTING_URL)}`,
  ]) {
    assert.equal(validateListingUrl(bad), null, `should reject ${String(bad).slice(0, 60)}`);
  }
});

test("buildUrl: only allowed hosts, every value encoded, no injected parameters or host changes", () => {
  assert.throws(() => buildUrl("evil.example", "/x"));
  assert.throws(() => buildUrl("cargurus.com.evil.example", "/x"));
  const hostile = 'Corolla&maxPrice=1#@evil.example/"><script>';
  const u = new URL(buildUrl("www.cargurus.com", "/Cars/search", { model: hostile, maxPrice: 9000 }));
  assert.equal(u.hostname, "www.cargurus.com");
  assert.equal(u.searchParams.get("model"), hostile); // the whole value stays one encoded parameter
  assert.equal(u.searchParams.get("maxPrice"), "9000");
  assert.equal([...u.searchParams.keys()].length, 2);
  assert.equal(u.hash, "");
  const p = new URL(buildUrl("www.cars.com", "/shopping/../../evil/<x>"));
  assert.equal(p.hostname, "www.cars.com");
  assert.ok(!p.pathname.includes("<"));
  assert.ok(allowedHost("www.toyota.com") && !allowedHost("toyota.com.example"));
});

test("allowlist: exact hostnames only, no subdomain wildcards", () => {
  for (const h of ALLOWED_HOSTS) assert.ok(allowedHost(h) && allowedHost(h.toUpperCase()), h);
  for (const h of ["facebook.com", "l.facebook.com", "m.facebook.com", "cars.com", "click.cars.com", "a.www.kia.com", "honda.com", "toyotacertified.com", ""]) {
    assert.equal(allowedHost(h), false, `${h} should not be allowed`);
  }
  assert.throws(() => buildUrl("l.facebook.com", "/l.php"));
});
