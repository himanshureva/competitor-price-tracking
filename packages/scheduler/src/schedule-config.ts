import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CompetitorId } from "./adapter-contract.js";

export interface TokenBucketConfig {
  capacity: number;
  refillPerSecond: number;
}

export interface RetryConfig {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  retryOnStatuses: number[];
}

export interface CircuitBreakerConfig {
  failureThreshold: number;
  cooldownMs: number;
  successThreshold: number;
}

export interface JitterConfig {
  min: number;
  max: number;
}

export interface CompetitorScheduleConfig {
  enabled: boolean;
  /** Cron for priority SKU refresh (e.g. every 4h). */
  priorityCron: string;
  /** Cron for full active catalog (e.g. daily). */
  fullCatalogCron: string;
  maxConcurrent: number;
  tokenBucket: TokenBucketConfig;
  minDelayMs: number;
  jitterMs: JitterConfig;
  retry: RetryConfig;
  circuitBreaker: CircuitBreakerConfig;
}

export interface PilotScheduleConfig {
  pilotCityId: string;
  warehouseOrStoreId: string | null;
  defaultTimezone: string;
  /** Emit heartbeat observation when content unchanged for this many hours. */
  heartbeatUnchangedObservationHours: number;
  competitors: Record<string, CompetitorScheduleConfig>;
}

const DEFAULT_COMPETITOR: CompetitorScheduleConfig = {
  enabled: true,
  priorityCron: "0 */4 * * *",
  fullCatalogCron: "0 3 * * *",
  maxConcurrent: 2,
  tokenBucket: { capacity: 10, refillPerSecond: 0.5 },
  minDelayMs: 250,
  jitterMs: { min: 100, max: 2000 },
  retry: {
    maxAttempts: 5,
    baseDelayMs: 1000,
    maxDelayMs: 60_000,
    retryOnStatuses: [429, 403],
  },
  circuitBreaker: {
    failureThreshold: 5,
    cooldownMs: 120_000,
    successThreshold: 2,
  },
};

export function defaultPilotSchedule(): PilotScheduleConfig {
  return {
    pilotCityId: "bangalore",
    warehouseOrStoreId: null,
    defaultTimezone: "Asia/Kolkata",
    heartbeatUnchangedObservationHours: 24,
    competitors: {
      blinkit: { ...DEFAULT_COMPETITOR, priorityCron: "0 */4 * * *" },
      instamart: {
        ...DEFAULT_COMPETITOR,
        priorityCron: "15 */4 * * *",
        fullCatalogCron: "30 3 * * *",
      },
    },
  };
}

export function packageConfigPath(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // dist/ → ../config ; src/ → ../config
  return join(here, "..", "config", "pilot.schedule.json");
}

export function loadPilotSchedule(
  path: string = packageConfigPath(),
): PilotScheduleConfig {
  const raw = JSON.parse(readFileSync(path, "utf8")) as PilotScheduleConfig;
  return normalizeScheduleConfig(raw);
}

export function normalizeScheduleConfig(
  raw: Partial<PilotScheduleConfig> & {
    competitors?: Record<string, Partial<CompetitorScheduleConfig>>;
  },
): PilotScheduleConfig {
  const base = defaultPilotSchedule();
  const competitors: Record<string, CompetitorScheduleConfig> = {
    ...base.competitors,
  };

  for (const [id, partial] of Object.entries(raw.competitors ?? {})) {
    const prev = competitors[id] ?? { ...DEFAULT_COMPETITOR };
    competitors[id] = {
      ...prev,
      ...partial,
      tokenBucket: { ...prev.tokenBucket, ...(partial.tokenBucket ?? {}) },
      jitterMs: { ...prev.jitterMs, ...(partial.jitterMs ?? {}) },
      retry: { ...prev.retry, ...(partial.retry ?? {}) },
      circuitBreaker: {
        ...prev.circuitBreaker,
        ...(partial.circuitBreaker ?? {}),
      },
    };
  }

  return {
    pilotCityId: raw.pilotCityId ?? base.pilotCityId,
    warehouseOrStoreId:
      raw.warehouseOrStoreId !== undefined
        ? raw.warehouseOrStoreId
        : base.warehouseOrStoreId,
    defaultTimezone: raw.defaultTimezone ?? base.defaultTimezone,
    heartbeatUnchangedObservationHours:
      raw.heartbeatUnchangedObservationHours ??
      base.heartbeatUnchangedObservationHours,
    competitors,
  };
}

export function enabledCompetitors(
  config: PilotScheduleConfig,
): CompetitorId[] {
  return Object.entries(config.competitors)
    .filter(([, c]) => c.enabled)
    .map(([id]) => id as CompetitorId);
}

export function competitorConfig(
  config: PilotScheduleConfig,
  competitor: CompetitorId,
): CompetitorScheduleConfig {
  const c = config.competitors[competitor];
  if (!c) {
    throw new Error(`No schedule config for competitor "${competitor}"`);
  }
  return c;
}
