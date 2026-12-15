import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { normalizeInstamart } from "../src/adapters/instamart/normalize.js";
import type { RawCompetitorPayload } from "../src/types.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixture = JSON.parse(
  readFileSync(
    path.join(root, "fixtures/instamart/bangalore-sample.json"),
    "utf8",
  ),
);

function rawFromFixture(body: unknown): RawCompetitorPayload {
  return {
    competitor: "instamart",
    strategy: "manual_upload",
    jobId: "test-instamart-1",
    cityId: "bangalore",
    warehouseOrStoreId: null,
    fetchedAt: "2026-03-15T06:00:00.000Z",
    body,
    provenance: {
      source: "fixture:instamart/bangalore-sample.json",
      contentHash: "fixture-instamart",
    },
  };
}

describe("Instamart normalize (golden fixture)", () => {
  it("maps sample raw → CanonicalListing[]", () => {
    const listings = normalizeInstamart(rawFromFixture(fixture));
    expect(listings).toHaveLength(3);

    expect(listings[0]).toMatchObject({
      competitor: "instamart",
      externalListingId: "im-501",
      title: "Amul Taaza Homogenised Toned Milk",
      brand: "Amul",
      sizeValue: 500,
      sizeUnit: "ml",
      variant: "Toned",
      gtin: "8901262010016",
      mrp: 28,
      sellingPrice: 27,
      cityId: "bangalore",
      warehouseOrStoreId: "IM-BLR-HSR",
      inStock: true,
    });

    expect(listings[1]).toMatchObject({
      externalListingId: "im-502",
      sizeValue: 12,
      sizeUnit: "pcs",
      variant: "Masala",
      sellingPrice: 132,
      inStock: true,
    });

    expect(listings[2]).toMatchObject({
      externalListingId: "im-503",
      sizeValue: 1,
      sizeUnit: "l",
      sellingPrice: 169,
      inStock: false,
    });
  });
});
