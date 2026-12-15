import { describe, expect, it } from "vitest";
import { createDefaultRegistry } from "../src/registry.js";
import { loadPilotConfig } from "../src/config.js";
import { normalizeBrand } from "../src/helpers/brand.js";

describe("AdapterRegistry", () => {
  it("lists blinkit and instamart when enabled", () => {
    const registry = createDefaultRegistry({
      pilotCityId: "bangalore",
      enabledCompetitors: ["blinkit", "instamart"],
      defaultStrategy: "manual_upload",
    });

    expect(registry.knownIds()).toEqual(
      expect.arrayContaining(["blinkit", "instamart"]),
    );
    const enabled = registry.listEnabled();
    expect(enabled.map((a) => a.id)).toEqual(["blinkit", "instamart"]);
    expect(registry.get("blinkit").capabilities.barcodeLookup).toBe(true);
  });

  it("rejects disabled competitor get()", () => {
    const registry = createDefaultRegistry({
      enabledCompetitors: ["blinkit"],
    });
    expect(() => registry.get("instamart")).toThrow(/not in/);
  });
});

describe("loadPilotConfig", () => {
  it("reads pilot city and strategies from env", () => {
    const config = loadPilotConfig({
      CPT_PILOT_CITY_ID: "mumbai",
      CPT_PILOT_WAREHOUSE_ID: "mum-01",
      CPT_DEFAULT_FETCH_STRATEGY: "manual_upload",
      CPT_STRATEGY_BLINKIT: "licensed_feed",
      CPT_ENABLED_COMPETITORS: "blinkit",
    });
    expect(config.pilotCityId).toBe("mumbai");
    expect(config.warehouseOrStoreId).toBe("mum-01");
    expect(config.strategies.blinkit).toBe("licensed_feed");
    expect(config.enabledCompetitors).toEqual(["blinkit"]);
  });
});

describe("normalizeBrand", () => {
  it("strips legal suffixes", () => {
    expect(normalizeBrand("Nestle India Pvt Ltd")).toBe("nestle india");
    expect(normalizeBrand("Tata Consumer Products Ltd")).toBe(
      "tata consumer products",
    );
  });
});
