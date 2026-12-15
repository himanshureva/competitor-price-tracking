import type { ApiClient } from './client'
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

async function request<T>(baseUrl: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`API ${res.status} ${path}${body ? `: ${body}` : ''}`)
  }
  return res.json() as Promise<T>
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') qs.set(key, String(value))
  }
  const s = qs.toString()
  return s ? `?${s}` : ''
}

/**
 * Real HTTP client hitting plan §8 `/v1/...` routes.
 * Enable with `VITE_API_MODE=http` and optional `VITE_API_BASE_URL`.
 */
export function createHttpClient(baseUrl = '/v1'): ApiClient {
  return {
    getCoverage(city: CityId = 'blr') {
      return request<CoverageSummary>(baseUrl, `/coverage${toQuery({ city })}`)
    },

    getGaps(query: GapsQuery = {}) {
      return request<PriceGap[]>(
        baseUrl,
        `/gaps${toQuery({
          city: query.city,
          competitor: query.competitor,
          min_pct: query.minPct,
          direction: query.direction,
        })}`,
      )
    },

    getProductPrices(productId: string, city: CityId = 'blr') {
      return request<ProductPrices>(baseUrl, `/products/${productId}/prices${toQuery({ city })}`)
    },

    getPriceHistory(productId: string, query: HistoryQuery) {
      return request<PriceHistoryPoint[]>(
        baseUrl,
        `/products/${productId}/price-history${toQuery({
          city: query.city,
          from: query.from,
          to: query.to,
        })}`,
      )
    },

    getMatchQueue(city: CityId = 'blr') {
      return request<MatchQueueItem[]>(baseUrl, `/matches/queue${toQuery({ city })}`)
    },

    postMatch(action: MatchAction) {
      return request<{ ok: true }>(baseUrl, '/matches', {
        method: 'POST',
        body: JSON.stringify(action),
      })
    },

    getAlerts(city: CityId = 'blr') {
      return request<FiredAlert[]>(baseUrl, `/alerts${toQuery({ city })}`)
    },

    muteAlert(alertId: string, muteHours = 24) {
      return request<FiredAlert>(baseUrl, `/alerts/${alertId}/mute`, {
        method: 'POST',
        body: JSON.stringify({ muteHours }),
      })
    },

    getAlertRules() {
      return request<AlertRule[]>(baseUrl, '/alerts/rules')
    },
  }
}
