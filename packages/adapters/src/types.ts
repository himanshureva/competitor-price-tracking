/**
 * Shared contracts for competitor ingest → normalize (plan §3).
 */

export type CompetitorId = "blinkit" | "instamart" | (string & {});

export type FetchStrategyId =
  | "partner_api"
  | "licensed_feed"
  | "official_public"
  | "manual_upload";

export type SizeUnit = "g" | "kg" | "ml" | "l" | "pcs" | "unknown";

/** Pilot / job city scope. */
export interface CityScope {
  cityId: string;
  /** Optional dark-store / warehouse pin when known. */
  warehouseOrStoreId?: string | null;
  /** Optional lat/lng for location-scoped assortment (unused by manual_upload). */
  latitude?: number | null;
  longitude?: number | null;
}

/** Hint from our catalog to scope fetch jobs. */
export interface SkuHint {
  sku?: string;
  gtin?: string | null;
  brand?: string | null;
  title?: string | null;
  sizeValue?: number | null;
  sizeUnit?: SizeUnit | null;
  variant?: string | null;
}

export interface FetchJob {
  jobId: string;
  competitor: CompetitorId;
  strategy: FetchStrategyId;
  cityId: string;
  warehouseOrStoreId?: string | null;
  /** Strategy-specific payload (e.g. upload path, partner query). */
  params: Record<string, unknown>;
  catalogHints?: SkuHint[];
  createdAt: string;
}

export interface RawCompetitorPayload {
  competitor: CompetitorId;
  strategy: FetchStrategyId;
  jobId: string;
  cityId: string;
  warehouseOrStoreId?: string | null;
  fetchedAt: string;
  /** Opaque competitor payload (JSON object / array / string). */
  body: unknown;
  /** Provenance for audit (path, request id, content hash, etc.). */
  provenance: {
    source: string;
    requestId?: string;
    contentHash?: string;
    notes?: string;
  };
}

/**
 * Canonical listing DTO after normalize (plan §3).
 */
export interface CanonicalListing {
  competitor: CompetitorId;
  externalListingId: string;
  url: string | null;
  title: string;
  brand: string | null;
  sizeValue: number | null;
  sizeUnit: SizeUnit | null;
  variant: string | null;
  gtin: string | null;
  barcode: string | null;
  mrp: number | null;
  sellingPrice: number | null;
  currency: string;
  inStock: boolean | null;
  cityId: string;
  warehouseOrStoreId: string | null;
  fetchedAt: string;
  /** Pointer to stored raw blob / in-memory provenance key. */
  rawRef: string;
}

export interface AdapterCapabilities {
  cities: string[];
  barcodeLookup: boolean;
  searchByText: boolean;
  partnerFeed: boolean;
}

export interface CompetitorAdapter {
  readonly id: CompetitorId;
  readonly capabilities: AdapterCapabilities;

  planJobs(scope: CityScope, catalogHints: SkuHint[]): FetchJob[];
  fetch(job: FetchJob): Promise<RawCompetitorPayload>;
  normalize(raw: RawCompetitorPayload): CanonicalListing[];
}

export interface PilotConfig {
  pilotCityId: string;
  warehouseOrStoreId: string | null;
  /** Default fetch strategy when not overridden per competitor. */
  defaultStrategy: FetchStrategyId;
  /** Absolute or relative directory for manual_upload JSON/CSV drops. */
  manualUploadDir: string;
  /** Per-competitor strategy overrides. */
  strategies: Partial<Record<CompetitorId, FetchStrategyId>>;
  /** Enabled competitor ids. */
  enabledCompetitors: CompetitorId[];
}
