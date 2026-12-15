/** @cpt/adapters — public API */

export type {
  AdapterCapabilities,
  CanonicalListing,
  CityScope,
  CompetitorAdapter,
  CompetitorId,
  FetchJob,
  FetchStrategyId,
  PilotConfig,
  RawCompetitorPayload,
  SizeUnit,
  SkuHint,
} from "./types.js";

export { loadPilotConfig, strategyFor } from "./config.js";
export { AdapterRegistry, createDefaultRegistry } from "./registry.js";
export type { AdapterFactory } from "./registry.js";

export { BaseCompetitorAdapter } from "./adapters/base.js";
export type { AdapterDeps } from "./adapters/base.js";
export { BlinkitAdapter, normalizeBlinkit } from "./adapters/blinkit/index.js";
export {
  InstamartAdapter,
  normalizeInstamart,
} from "./adapters/instamart/index.js";

export { parseSize, toBaseUnit, sizesEqual } from "./helpers/size.js";
export type { ParsedSize } from "./helpers/size.js";
export { normalizeBrand } from "./helpers/brand.js";

export { createFetchStrategy } from "./fetch/create-strategy.js";
export {
  FetchStrategyNotConfiguredError,
  ManualUploadNotFoundError,
} from "./fetch/types.js";
export type { FetchStrategy } from "./fetch/types.js";
export { ManualUploadStrategy } from "./fetch/strategies/manual-upload.js";
export { PartnerApiStrategy } from "./fetch/strategies/partner-api.js";
export { LicensedFeedStrategy } from "./fetch/strategies/licensed-feed.js";
export { OfficialPublicStrategy } from "./fetch/strategies/official-public.js";
