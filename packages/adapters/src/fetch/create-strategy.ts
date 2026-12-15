import type { FetchStrategyId } from "../types.js";
import type { FetchStrategy } from "./types.js";
import { LicensedFeedStrategy } from "./strategies/licensed-feed.js";
import { ManualUploadStrategy } from "./strategies/manual-upload.js";
import { OfficialPublicStrategy } from "./strategies/official-public.js";
import { PartnerApiStrategy } from "./strategies/partner-api.js";

export interface CreateStrategyOptions {
  uploadDir: string;
}

export function createFetchStrategy(
  id: FetchStrategyId,
  options: CreateStrategyOptions,
): FetchStrategy {
  switch (id) {
    case "manual_upload":
      return new ManualUploadStrategy({ uploadDir: options.uploadDir });
    case "partner_api":
      return new PartnerApiStrategy();
    case "licensed_feed":
      return new LicensedFeedStrategy();
    case "official_public":
      return new OfficialPublicStrategy();
    default: {
      const _exhaustive: never = id;
      throw new Error(`Unknown fetch strategy: ${String(_exhaustive)}`);
    }
  }
}
