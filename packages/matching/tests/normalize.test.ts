import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { brandsEqual, normalizeBrand } from "../src/normalize/brand.js";
import { gtinsEqual, normalizeGtin } from "../src/normalize/gtin.js";
import {
  normalizeSize,
  parseSizeFromText,
  sizesEqual,
} from "../src/normalize/size.js";
import { variantsCompatible, variantTokens } from "../src/normalize/variant.js";

describe("normalizeBrand", () => {
  it("casefolds and strips legal suffixes", () => {
    assert.equal(normalizeBrand("Amul Pvt Ltd"), "amul");
    assert.equal(normalizeBrand("Coca-Cola Inc."), "coca cola");
    assert.equal(normalizeBrand("  Nestlé  "), "nestle");
  });

  it("equates brands after normalization", () => {
    assert.equal(brandsEqual("Amul Pvt. Ltd.", "amul"), true);
    assert.equal(brandsEqual("Dove", "Lux"), false);
  });
});

describe("normalizeSize", () => {
  it("converts kg and L to base units", () => {
    assert.deepEqual(normalizeSize(1, "kg"), { value: 1000, unit: "g" });
    assert.deepEqual(normalizeSize(1, "L"), { value: 1000, unit: "ml" });
    assert.deepEqual(normalizeSize(500, "ml"), { value: 500, unit: "ml" });
  });

  it("treats 1kg ≡ 1000g", () => {
    assert.equal(
      sizesEqual(normalizeSize(1, "kg"), normalizeSize(1000, "g")),
      true,
    );
  });

  it("parses free-text and pack sizes", () => {
    assert.deepEqual(parseSizeFromText("Amul Milk 500 g"), {
      value: 500,
      unit: "g",
    });
    assert.deepEqual(parseSizeFromText("Juice 6x200ml"), {
      value: 1200,
      unit: "ml",
    });
  });
});

describe("normalizeGtin", () => {
  it("keeps digit GTINs and equates UPC/EAN padding", () => {
    assert.equal(normalizeGtin("8901262010016"), "8901262010016");
    assert.equal(gtinsEqual("012345678905", "0012345678905"), true);
    assert.equal(normalizeGtin("abc"), null);
  });
});

describe("variantTokens", () => {
  it("extracts pack-of and sugar-free signals", () => {
    const tokens = variantTokens("Diet Sugar Free pack of 6");
    assert.equal(tokens.has("diet"), true);
    assert.equal(tokens.has("sugarfree"), true);
    assert.equal(tokens.has("packof6"), true);
  });

  it("blocks shampoo vs conditioner", () => {
    const r = variantsCompatible("shampoo", "conditioner");
    assert.equal(r.ok, false);
  });

  it("allows missing non-significant variant on one side", () => {
    assert.equal(variantsCompatible("mango", null).ok, true);
  });

  it("requires overlap when significant hints are present", () => {
    assert.equal(variantsCompatible("diet", null).ok, false);
    assert.equal(variantsCompatible("diet", "diet sugarfree").ok, true);
  });
});
