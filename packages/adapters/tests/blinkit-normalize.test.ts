import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { normalizeBlinkit } from "../src/adapters/blinkit/normalize.js";
import type { RawCompetitorPayload } from "../src/types.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixture = JSON.parse(
  readFileSync(
    path.join(root, "fixtures/blinkit/bangalore-sample.json"),
    "utf8",
  ),
);

function rawFromFixture(body: unknown): RawCompetitorPayload {
  return {
    competitor: "blinkit",
    strategy: "manual_upload",
    jobId: "test-blinkit-1",
    cityId: "bangalore",
    warehouseOrStoreId: null,
    fetchedAt: "2026-03-15T06:00:00.000Z",
    body,
    provenance: {
      source: "fixture:blinkit/bangalore-sample.json",
      contentHash: "fixture-blinkit",
    },
  };
}

describe("Blinkit normalize (golden fixture)", () => {
  it("maps sample raw → CanonicalListing[]", () => {
    const listings = normalizeBlinkit(rawFromFixture(fixture));
    expect(listings).toHaveLength(3);

    expect(listings[0]).toMatchObject({
      competitor: "blinkit",
      externalListingId: "blk-1001",
      title: "Amul Taaza Toned Milk",
      brand: "Amul",
      sizeValue: 500,
      sizeUnit: "ml",
      variant: "Toned",
      gtin: "8901262010016",
      mrp: 28,
      sellingPrice: 26,
      currency: "INR",
      inStock: true,
      cityId: "bangalore",
      warehouseOrStoreId: "blr-koramangala-01",
      rawRef: "fixture-blinkit",
    });

    expect(listings[1]).toMatchObject({
      externalListingId: "blk-1002",
      sizeValue: 600,
      sizeUnit: "g",
      sellingPrice: 165,
      inStock: true,
    });

    expect(listings[2]).toMatchObject({
      externalListingId: "blk-1003",
      title: "Tata Salt",
      sizeValue: 1,
      sizeUnit: "kg",
      barcode: "8901042956183",
      sellingPrice: 28,
    });
  });
});
