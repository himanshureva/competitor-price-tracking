import { randomUUID } from "node:crypto";
import type {
  AdapterCapabilities,
  CanonicalListing,
  CityScope,
  CompetitorAdapter,
  CompetitorId,
  FetchJob,
  FetchStrategyId,
  RawCompetitorPayload,
  SkuHint,
} from "./adapter-contract.js";
import { FetchHttpError } from "./errors.js";

export interface StubAdapterOptions {
  id: CompetitorId;
  strategy?: FetchStrategyId;
  capabilities?: Partial<AdapterCapabilities>;
  /**
   * Simulated fetch. Default returns a tiny manual_upload-shaped payload.
   * Throw FetchHttpError(429|403) to exercise retries / circuit breaker.
   */
  fetchImpl?: (job: FetchJob) => Promise<RawCompetitorPayload>;
  /** Optional mutable body for content-hash / idempotency tests. */
  body?: unknown;
}

/**
 * Local CompetitorAdapter stub for unit tests and for running the scheduler
 * before `packages/adapters` is merged. Not a scraper — returns fixture data only.
 */
export class StubCompetitorAdapter implements CompetitorAdapter {
  readonly id: CompetitorId;
  readonly capabilities: AdapterCapabilities;
  private readonly strategy: FetchStrategyId;
  private readonly fetchImpl?: StubAdapterOptions["fetchImpl"];
  body: unknown;

  constructor(opts: StubAdapterOptions) {
    this.id = opts.id;
    this.strategy = opts.strategy ?? "manual_upload";
    this.fetchImpl = opts.fetchImpl;
    this.body = opts.body ?? {
      listings: [
        {
          external_listing_id: `${opts.id}-demo-1`,
          title: "Demo SKU 500 g",
          selling_price: 99,
        },
      ],
    };
    this.capabilities = {
      cities: ["bangalore"],
      barcodeLookup: false,
      searchByText: false,
      partnerFeed: false,
      ...opts.capabilities,
    };
  }

  planJobs(scope: CityScope, catalogHints: SkuHint[]): FetchJob[] {
    return [
      {
        jobId: `${this.id}-${scope.cityId}-${randomUUID()}`,
        competitor: this.id,
        strategy: this.strategy,
        cityId: scope.cityId,
        warehouseOrStoreId: scope.warehouseOrStoreId ?? null,
        params: {
          file: `${this.id}/${scope.cityId}.json`,
          hintCount: catalogHints.length,
        },
        catalogHints,
        createdAt: new Date().toISOString(),
      },
    ];
  }

  async fetch(job: FetchJob): Promise<RawCompetitorPayload> {
    if (this.fetchImpl) return this.fetchImpl(job);
    return {
      competitor: this.id,
      strategy: this.strategy,
      jobId: job.jobId,
      cityId: job.cityId,
      warehouseOrStoreId: job.warehouseOrStoreId ?? null,
      fetchedAt: new Date().toISOString(),
      body: this.body,
      provenance: {
        source: "stub:manual_upload",
        notes: "Local stub — replace with @cpt/adapters",
      },
    };
  }

  normalize(raw: RawCompetitorPayload): CanonicalListing[] {
    const listings = (raw.body as { listings?: unknown[] })?.listings;
    if (!Array.isArray(listings)) return [];
    return listings.map((row, i) => {
      const r = row as Record<string, unknown>;
      return {
        competitor: this.id,
        externalListingId: String(r.external_listing_id ?? `${this.id}-${i}`),
        url: null,
        title: String(r.title ?? "unknown"),
        brand: null,
        sizeValue: null,
        sizeUnit: null,
        variant: null,
        gtin: null,
        barcode: null,
        mrp: null,
        sellingPrice:
          typeof r.selling_price === "number" ? r.selling_price : null,
        currency: "INR",
        inStock: true,
        cityId: raw.cityId,
        warehouseOrStoreId: raw.warehouseOrStoreId ?? null,
        fetchedAt: raw.fetchedAt,
        rawRef: raw.jobId,
      };
    });
  }
}

/** Build stub Blinkit + Instamart adapters for pilot smoke tests. */
export function createPilotStubAdapters(opts?: {
  fetchImpl?: (competitor: CompetitorId, job: FetchJob) => Promise<RawCompetitorPayload>;
}): Record<CompetitorId, CompetitorAdapter> {
  const make = (id: CompetitorId) =>
    new StubCompetitorAdapter({
      id,
      fetchImpl: opts?.fetchImpl
        ? (job) => opts.fetchImpl!(id, job)
        : undefined,
    });
  return {
    blinkit: make("blinkit"),
    instamart: make("instamart"),
  };
}

export { FetchHttpError };
