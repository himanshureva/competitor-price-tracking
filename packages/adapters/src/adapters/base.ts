import { randomUUID } from "node:crypto";
import { strategyFor } from "../config.js";
import { createFetchStrategy } from "../fetch/create-strategy.js";
import type { FetchStrategy } from "../fetch/types.js";
import type {
  CanonicalListing,
  CityScope,
  CompetitorAdapter,
  CompetitorId,
  FetchJob,
  FetchStrategyId,
  PilotConfig,
  RawCompetitorPayload,
  SkuHint,
} from "../types.js";

export interface AdapterDeps {
  config: PilotConfig;
  /** Optional strategy override map (tests). */
  strategies?: Partial<Record<FetchStrategyId, FetchStrategy>>;
}

/**
 * Shared planJobs + fetch wiring; subclasses only implement normalize + id.
 */
export abstract class BaseCompetitorAdapter implements CompetitorAdapter {
  abstract readonly id: CompetitorId;
  abstract readonly capabilities: CompetitorAdapter["capabilities"];

  constructor(protected readonly deps: AdapterDeps) {}

  protected resolveStrategy(strategyId: FetchStrategyId): FetchStrategy {
    const override = this.deps.strategies?.[strategyId];
    if (override) return override;
    return createFetchStrategy(strategyId, {
      uploadDir: this.deps.config.manualUploadDir,
    });
  }

  planJobs(scope: CityScope, catalogHints: SkuHint[]): FetchJob[] {
    const strategy = strategyFor(this.deps.config, this.id);
    const cityId = scope.cityId || this.deps.config.pilotCityId;
    const warehouseOrStoreId =
      scope.warehouseOrStoreId ?? this.deps.config.warehouseOrStoreId;

    const createdAt = new Date().toISOString();
    const jobId = `${this.id}-${cityId}-${randomUUID()}`;

    const params: Record<string, unknown> = {
      // Convention: uploads/{competitor}/{cityId}.json
      file: `${this.id}/${cityId}.json`,
    };

    if (catalogHints.length > 0) {
      params.hintCount = catalogHints.length;
      params.gtins = catalogHints
        .map((h) => h.gtin)
        .filter((g): g is string => Boolean(g));
    }

    return [
      {
        jobId,
        competitor: this.id,
        strategy,
        cityId,
        warehouseOrStoreId,
        params,
        catalogHints,
        createdAt,
      },
    ];
  }

  async fetch(job: FetchJob): Promise<RawCompetitorPayload> {
    if (job.competitor !== this.id) {
      throw new Error(
        `Job competitor "${job.competitor}" does not match adapter "${this.id}"`,
      );
    }
    const strategy = this.resolveStrategy(job.strategy);
    return strategy.fetch(job);
  }

  abstract normalize(raw: RawCompetitorPayload): CanonicalListing[];
}
