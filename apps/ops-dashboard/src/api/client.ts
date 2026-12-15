import type {
  AlertRule,
  CityId,
  CoverageSummary,
  FiredAlert,
  GapsQuery,
  HistoryQuery,
  MatchAction,
  MatchQueueItem,
  PriceGap,
  PriceHistoryPoint,
  ProductPrices,
} from './types'
import { createHttpClient } from './httpClient'
import { createMockClient } from './mockClient'

/**
 * Ops dashboard API surface.
 * Paths mirror plan §8 `/v1/...` endpoints so a real backend can plug in later.
 */
export interface ApiClient {
  getCoverage(city?: CityId): Promise<CoverageSummary>
  getGaps(query?: GapsQuery): Promise<PriceGap[]>
  getProductPrices(productId: string, city?: CityId): Promise<ProductPrices>
  getPriceHistory(productId: string, query: HistoryQuery): Promise<PriceHistoryPoint[]>
  getMatchQueue(city?: CityId): Promise<MatchQueueItem[]>
  postMatch(action: MatchAction): Promise<{ ok: true }>
  getAlerts(city?: CityId): Promise<FiredAlert[]>
  muteAlert(alertId: string, muteHours?: number): Promise<FiredAlert>
  getAlertRules(): Promise<AlertRule[]>
}

export type ApiMode = 'mock' | 'http'

export function createApiClient(mode: ApiMode = 'mock', baseUrl = '/v1'): ApiClient {
  if (mode === 'http') {
    return createHttpClient(baseUrl)
  }
  return createMockClient()
}

/** Active client — swap via `VITE_API_MODE=http` when backend is ready. */
const mode = (import.meta.env.VITE_API_MODE as ApiMode | undefined) ?? 'mock'
const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/v1'

export const api: ApiClient = createApiClient(mode, baseUrl)
