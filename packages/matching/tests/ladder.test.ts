import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchListing } from "../src/ladder.js";
import { DEFAULT_MATCHING_CONFIG } from "../src/types.js";
import { catalog, listing } from "./fixtures.js";

describe("matching ladder — GTIN", () => {
  it("auto-links on exact GTIN", () => {
    const result = matchListing(
      listing({
        externalListingId: "b1",
        title: "Amul Milk Toned 1 Litre",
        brand: "Amul",
        gtin: "8901262010016",
      }),
      catalog,
    );
    assert.equal(result.action, "auto_link");
    assert.equal(result.method, "gtin");
    assert.equal(result.productId, "p-amul-toned-1l");
    assert.ok(result.confidence >= 0.95);
  });

  it("ignores inactive products even with matching GTIN", () => {
    const result = matchListing(
      listing({
        externalListingId: "x",
        title: "Inactive",
        gtin: "9999999999999",
      }),
      catalog,
    );
    assert.notEqual(result.productId, "p-inactive");
  });
});

describe("matching ladder — brand+size+variant rules", () => {
  it("auto-links when brand and size units convert equal", () => {
    const result = matchListing(
      listing({
        externalListingId: "b2",
        title: "Amul Toned Milk",
        brand: "Amul Limited",
        sizeValue: 500,
        sizeUnit: "ml",
        variant: "toned",
        // no GTIN → fall through to rules
      }),
      catalog,
    );
    assert.equal(result.action, "auto_link");
    assert.equal(result.method, "rules");
    assert.equal(result.productId, "p-amul-toned-500ml");
  });

  it("does not rules-match shampoo to conditioner", () => {
    const result = matchListing(
      listing({
        externalListingId: "d1",
        title: "Dove Intense Repair Conditioner",
        brand: "Dove",
        sizeValue: 340,
        sizeUnit: "ml",
        variant: "conditioner",
      }),
      catalog,
    );
    // Should not auto-link to shampoo via rules
    assert.notEqual(result.productId, "p-dove-shampoo-340");
    if (result.method === "rules") {
      assert.equal(result.productId, "p-dove-cond-340");
    }
  });

  it("auto-links diet listing to diet SKU, not regular", () => {
    const result = matchListing(
      listing({
        externalListingId: "c1",
        title: "Coca Cola Diet 750ml",
        brand: "Coca-Cola",
        sizeValue: 750,
        sizeUnit: "ml",
        variant: "diet",
        categoryId: "beverages",
      }),
      catalog,
    );
    assert.equal(result.action, "auto_link");
    assert.equal(result.method, "rules");
    assert.equal(result.productId, "p-coke-diet-750");
  });
});

describe("matching ladder — fuzzy + ambiguity", () => {
  it("sends mid-confidence fuzzy to review", () => {
    const result = matchListing(
      listing({
        externalListingId: "f1",
        title: "Dove Repair Care Shampoo Bottle",
        brand: "Dove",
        categoryId: "personal-care",
        // no size → skip rules; fuzzy within brand
      }),
      catalog,
      {
        config: {
          ...DEFAULT_MATCHING_CONFIG,
          fuzzyAutoThreshold: 0.99, // force review even for strong titles
          fuzzyReviewFloor: 0.3,
        },
      },
    );
    assert.equal(result.action, "review");
    assert.equal(result.method, "fuzzy");
    assert.ok(result.candidates.length >= 1);
  });

  it("forces review when top-2 fuzzy scores are within epsilon", () => {
    // Strip size/variant so ladder reaches fuzzy; two near-tied titles → ambiguity
    const slimCatalog = [
      {
        productId: "p-a",
        name: "Amul Farm Fresh Milk Pouch",
        brand: "Amul",
        categoryId: "dairy",
      },
      {
        productId: "p-b",
        name: "Amul Farm Fresh Milk Packet",
        brand: "Amul",
        categoryId: "dairy",
      },
    ];
    const result = matchListing(
      listing({
        externalListingId: "amb",
        title: "Amul Farm Fresh Milk",
        brand: "Amul",
        categoryId: "dairy",
      }),
      slimCatalog,
      {
        config: {
          ...DEFAULT_MATCHING_CONFIG,
          fuzzyAutoThreshold: 0.99,
          fuzzyReviewFloor: 0.2,
          ambiguityEpsilon: 0.5,
        },
      },
    );
    assert.equal(result.action, "review");
    assert.equal(result.method, "fuzzy");
    assert.ok(result.reasons.some((r) => r.includes("ambiguous")));
  });

  it("returns no_match when nothing is close", () => {
    const result = matchListing(
      listing({
        externalListingId: "z",
        title: "Completely Unrelated Widget XYZ",
        brand: "UnknownBrand",
      }),
      catalog,
    );
    assert.equal(result.action, "no_match");
    assert.equal(result.candidates.length, 0);
  });
});
