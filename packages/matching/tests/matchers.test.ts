import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchByFuzzy } from "../src/matchers/fuzzy.js";
import { matchByGtin } from "../src/matchers/gtin.js";
import { matchByRules } from "../src/matchers/rules.js";
import { catalog, listing } from "./fixtures.js";

describe("matchByGtin", () => {
  it("returns empty without listing gtin", () => {
    assert.deepEqual(
      matchByGtin(listing({ externalListingId: "1", title: "x" }), catalog),
      [],
    );
  });
});

describe("matchByRules", () => {
  it("requires brand and resolvable size", () => {
    assert.deepEqual(
      matchByRules(
        listing({ externalListingId: "1", title: "Milk", brand: null }),
        catalog,
      ),
      [],
    );
  });

  it("matches 1L ≡ 1000ml full cream", () => {
    const hits = matchByRules(
      listing({
        externalListingId: "1",
        title: "Amul Full Cream",
        brand: "Amul",
        sizeValue: 1,
        sizeUnit: "L",
        variant: "fullcream",
      }),
      catalog,
    );
    assert.equal(hits.length, 1);
    assert.equal(hits[0]?.productId, "p-amul-fullcream-1l");
  });
});

describe("matchByFuzzy", () => {
  it("scopes to brand when present", () => {
    const hits = matchByFuzzy(
      listing({
        externalListingId: "1",
        title: "Intense Repair Shampoo",
        brand: "Dove",
        categoryId: "personal-care",
      }),
      catalog,
    );
    assert.ok(hits.every((h) => h.productId.startsWith("p-dove")));
  });
});
