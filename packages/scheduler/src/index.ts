/** @cpt/scheduler — polite fetch job scheduling (plan §6) */

export type {
  AdapterCapabilities,
  CanonicalListing,
  CityScope,
  CompetitorAdapter,
  CompetitorId,
  FetchJob,
  FetchStrategyId,
  RawCompetitorPayload,
  SizeUnit,
  SkuHint,
} from "./adapter-contract.js";
export { loadAdapterTypesModule } from "./adapter-contract.js";

export {
  FetchHttpError,
  CircuitOpenError,
  ConcurrencyCapError,
  httpStatusOf,
  retryAfterMsOf,
} from "./errors.js";

export { TokenBucket, delay } from "./token-bucket.js";
export {
  CircuitBreaker,
  CircuitBreakerRegistry,
  type CircuitState,
  type CircuitSnapshot,
  type CircuitBreakerOptions,
} from "./circuit-breaker.js";
export {
  withRetry,
  shouldRetryStatus,
  computeBackoffMs,
  type RetryOptions,
} from "./retry.js";
export { sampleJitterMs, applyStartJitter, type JitterRange } from "./jitter.js";
export {
  ConcurrencyLimiter,
  ConcurrencyRegistry,
} from "./concurrency.js";

export {
  InMemoryMetrics,
  MultiMetricsSink,
  type JobMetricEvent,
  type JobOutcome,
  type CompetitorCityHealth,
  type MetricsSink,
  type MetricsSnapshot,
} from "./metrics.js";

export {
  hashPayload,
  IdempotencyGuard,
  InMemoryIdempotencyStore,
  stableScopeJobKey,
  type IdempotencyRecord,
  type IdempotencyDecision,
  type IdempotencyStore,
} from "./idempotency.js";

export {
  defaultPilotSchedule,
  loadPilotSchedule,
  normalizeScheduleConfig,
  packageConfigPath,
  enabledCompetitors,
  competitorConfig,
  type PilotScheduleConfig,
  type CompetitorScheduleConfig,
  type TokenBucketConfig,
  type RetryConfig,
  type CircuitBreakerConfig,
  type JitterConfig,
} from "./schedule-config.js";

export {
  parseCron,
  cronMatches,
  cronMatchesInZone,
  zonedPartsAsUtcDate,
  type ParsedCron,
} from "./cron.js";

export {
  FairJobQueue,
  type Cadence,
  type QueuedFetchJob,
  type PlannedBatch,
} from "./queue.js";

export {
  FetchWorker,
  planAndEnqueue,
  type FetchResult,
  type FetchWorkerOptions,
  type ObservationHandler,
  type PlanAndEnqueueOptions,
} from "./worker.js";

export {
  Scheduler,
  type SchedulerDeps,
  type TickResult,
} from "./scheduler.js";

export {
  StubCompetitorAdapter,
  createPilotStubAdapters,
  type StubAdapterOptions,
} from "./stubs.js";
