import type { AdapterDeps } from "../base.js";
import { BaseCompetitorAdapter } from "../base.js";
import type { CanonicalListing, RawCompetitorPayload } from "../../types.js";
import { normalizeBlinkit } from "./normalize.js";

export class BlinkitAdapter extends BaseCompetitorAdapter {
  readonly id = "blinkit" as const;
  readonly capabilities = {
    cities: [] as string[],
    barcodeLookup: true,
    searchByText: true,
    partnerFeed: false,
  };

  constructor(deps: AdapterDeps) {
    super(deps);
    this.capabilities.cities = [deps.config.pilotCityId];
  }

  normalize(raw: RawCompetitorPayload): CanonicalListing[] {
    if (raw.competitor !== "blinkit") {
      throw new Error(`BlinkitAdapter cannot normalize competitor "${raw.competitor}"`);
    }
    return normalizeBlinkit(raw);
  }
}

export { normalizeBlinkit } from "./normalize.js";
export type { BlinkitRawItem, BlinkitRawEnvelope } from "./normalize.js";
