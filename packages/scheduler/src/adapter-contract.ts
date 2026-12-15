/**
 * CompetitorAdapter contract aligned with `packages/adapters` /
 * `@cpt/adapters` (plan §3).
 *
 * Prefer importing types from `@cpt/adapters` when wiring the monorepo.
 * These local stubs keep the scheduler buildable and type-safe in isolation.
 */

export type CompetitorId = "blinkit" | "instamart" | (string & {});

export type FetchStrategyId =
  | "partner_api"
  | "licensed_feed"
  | "official_public"
  | "manual_upload";

export type SizeUnit = "g" | "kg" | "ml" | "l" | "pcs" | "unknown";

/** Pilot / job city scope — city + optional warehouse pin. */
export interface CityScope {
  cityId: string;
  warehouseOrStoreId?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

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
  body: unknown;
  provenance: {
    source: string;
    requestId?: string;
    contentHash?: string;
    notes?: string;
  };
}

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
  rawRef: string;
}

export interface AdapterCapabilities {
  cities: string[];
  barcodeLookup: boolean;
  searchByText: boolean;
  partnerFeed: boolean;
}

/**
 * Port implemented by packages/adapters. Scheduler only calls planJobs + fetch;
 * normalize/match/store stay downstream.
 */
export interface CompetitorAdapter {
  readonly id: CompetitorId;
  readonly capabilities: AdapterCapabilities;

  planJobs(scope: CityScope, catalogHints: SkuHint[]): FetchJob[];
  fetch(job: FetchJob): Promise<RawCompetitorPayload>;
  normalize(raw: RawCompetitorPayload): CanonicalListing[];
}

/**
 * Resolve CompetitorAdapter types from `@cpt/adapters` when present.
 * Falls back to local stubs so unit tests can run without linking adapters.
 */
export async function loadAdapterTypesModule(): Promise<{
  source: "adapters-package" | "local-stubs";
}> {
  try {
    await import("@cpt/adapters");
    return { source: "adapters-package" };
  } catch {
    return { source: "local-stubs" };
  }
}
