import type { CompetitorId, FetchStrategyId, PilotConfig } from "./types.js";

const STRATEGY_IDS: FetchStrategyId[] = [
  "partner_api",
  "licensed_feed",
  "official_public",
  "manual_upload",
];

function parseStrategy(raw: string | undefined, fallback: FetchStrategyId): FetchStrategyId {
  if (!raw) return fallback;
  const v = raw.trim().toLowerCase() as FetchStrategyId;
  return STRATEGY_IDS.includes(v) ? v : fallback;
}

function parseList(raw: string | undefined, fallback: CompetitorId[]): CompetitorId[] {
  if (!raw || !raw.trim()) return fallback;
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean) as CompetitorId[];
}

/**
 * Load pilot city + strategy config from env (and optional overrides).
 *
 * Env:
 * - CPT_PILOT_CITY_ID (default: bangalore)
 * - CPT_PILOT_WAREHOUSE_ID
 * - CPT_DEFAULT_FETCH_STRATEGY (default: manual_upload)
 * - CPT_MANUAL_UPLOAD_DIR (default: ./uploads)
 * - CPT_ENABLED_COMPETITORS (comma list, default: blinkit,instamart)
 * - CPT_STRATEGY_BLINKIT / CPT_STRATEGY_INSTAMART
 */
export function loadPilotConfig(
  env: NodeJS.ProcessEnv = process.env,
  overrides: Partial<PilotConfig> = {},
): PilotConfig {
  const defaultStrategy = parseStrategy(
    env.CPT_DEFAULT_FETCH_STRATEGY,
    "manual_upload",
  );

  const base: PilotConfig = {
    pilotCityId: env.CPT_PILOT_CITY_ID?.trim() || "bangalore",
    warehouseOrStoreId: env.CPT_PILOT_WAREHOUSE_ID?.trim() || null,
    defaultStrategy,
    manualUploadDir: env.CPT_MANUAL_UPLOAD_DIR?.trim() || "./uploads",
    enabledCompetitors: parseList(env.CPT_ENABLED_COMPETITORS, [
      "blinkit",
      "instamart",
    ]),
    strategies: {
      blinkit: parseStrategy(env.CPT_STRATEGY_BLINKIT, defaultStrategy),
      instamart: parseStrategy(env.CPT_STRATEGY_INSTAMART, defaultStrategy),
    },
  };

  return {
    ...base,
    ...overrides,
    strategies: {
      ...base.strategies,
      ...(overrides.strategies ?? {}),
    },
  };
}

export function strategyFor(
  config: PilotConfig,
  competitor: CompetitorId,
): FetchStrategyId {
  return config.strategies[competitor] ?? config.defaultStrategy;
}
