import { describe, expect, it } from "vitest";
import { parseSize, sizesEqual, toBaseUnit } from "../src/helpers/size.js";

describe("parseSize", () => {
  it("parses simple metric sizes", () => {
    expect(parseSize("500 g")).toMatchObject({
      sizeValue: 500,
      sizeUnit: "g",
    });
    expect(parseSize("1 L")).toMatchObject({ sizeValue: 1, sizeUnit: "l" });
    expect(parseSize("750ml")).toMatchObject({
      sizeValue: 750,
      sizeUnit: "ml",
    });
  });

  it("parses multipacks as total quantity", () => {
    expect(parseSize("6x200ml")).toMatchObject({
      sizeValue: 1200,
      sizeUnit: "ml",
    });
    expect(parseSize("6 x 100 g")).toMatchObject({
      sizeValue: 600,
      sizeUnit: "g",
    });
  });

  it("parses pack of N", () => {
    expect(parseSize("pack of 12")).toMatchObject({
      sizeValue: 12,
      sizeUnit: "pcs",
    });
  });
});

describe("toBaseUnit / sizesEqual", () => {
  it("equates 1kg and 1000g", () => {
    expect(toBaseUnit(1, "kg")).toEqual({ value: 1000, unit: "g" });
    expect(sizesEqual(1, "kg", 1000, "g")).toBe(true);
    expect(sizesEqual(1, "l", 1000, "ml")).toBe(true);
    expect(sizesEqual(500, "ml", 500, "g")).toBe(false);
  });
});
