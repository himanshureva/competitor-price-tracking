import type { AdapterDeps } from "../base.js";
import { BaseCompetitorAdapter } from "../base.js";
import type { CanonicalListing, RawCompetitorPayload } from "../../types.js";
import { normalizeInstamart } from "./normalize.js";

export class InstamartAdapter extends BaseCompetitorAdapter {
  readonly id = "instamart" as const;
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
    if (raw.competitor !== "instamart") {
      throw new Error(
        `InstamartAdapter cannot normalize competitor "${raw.competitor}"`,
      );
    }
    return normalizeInstamart(raw);
  }
}

export { normalizeInstamart } from "./normalize.js";
export type { InstamartRawItem, InstamartRawEnvelope } from "./normalize.js";
