import {
  alertRulesFixture,
  alertsFixture,
  coverageFixture,
  gapsFixture,
  historyFixture,
  matchQueueFixture,
  productsFixture,
} from '../fixtures/data'
import type { ApiClient } from './client'
import type {
  CityId,
  GapsQuery,
  HistoryQuery,
  MatchAction,
  PriceGap,
  ProductPrices,
} from './types'

const delay = (ms = 180) => new Promise((r) => setTimeout(r, ms))

function clone<T>(value: T): T {
  return structuredClone(value)
}

export function createMockClient(): ApiClient {
  return {
    async getCoverage(city: CityId = 'blr') {
      await delay()
      const data = clone(coverageFixture)
      data.cityId = city
      return data
    },

    async getGaps(query: GapsQuery = {}) {
      await delay()
      let rows: PriceGap[] = clone(gapsFixture)
      if (query.city) rows = rows.filter((g) => g.cityId === query.city)
      if (query.competitor && query.competitor !== 'all') {
        rows = rows.filter((g) => g.competitor === query.competitor)
      }
      if (query.direction && query.direction !== 'all') {
        rows = rows.filter((g) => g.direction === query.direction)
      }
      if (query.minPct !== undefined) {
        const min = query.minPct
        rows = rows.filter((g) => Math.abs(g.gapPct) >= min)
      }
      return rows.sort((a, b) => Math.abs(b.gapPct) - Math.abs(a.gapPct))
    },

    async getProductPrices(productId: string, city: CityId = 'blr') {
      await delay()
      const product = productsFixture[productId]
      if (!product) {
        throw new Error(`Product ${productId} not found`)
      }
      const data: ProductPrices = clone(product)
      data.cityId = city
      return data
    },

    async getPriceHistory(productId: string, query: HistoryQuery) {
      await delay()
      void query.city
      const series = historyFixture[productId]
      if (!series) return []
      return clone(series)
    },

    async getMatchQueue(city: CityId = 'blr') {
      await delay()
      return clone(matchQueueFixture.filter((item) => item.cityId === city))
    },

    async postMatch(action: MatchAction) {
      await delay(120)
      if (action.type === 'accept' || action.type === 'no_equivalent') {
        const idx = matchQueueFixture.findIndex((item) => item.id === action.queueId)
        if (idx >= 0) matchQueueFixture.splice(idx, 1)
      } else if (action.type === 'reject') {
        const item = matchQueueFixture.find((i) => i.id === action.queueId)
        if (item) {
          item.candidates = item.candidates.filter((c) => c.listingId !== action.listingId)
          if (item.candidates.length === 0) {
            const idx = matchQueueFixture.findIndex((i) => i.id === action.queueId)
            if (idx >= 0) matchQueueFixture.splice(idx, 1)
          }
        }
      }
      return { ok: true as const }
    },

    async getAlerts(city: CityId = 'blr') {
      await delay()
      return clone(alertsFixture.filter((a) => a.cityId === city))
    },

    async muteAlert(alertId: string, muteHours = 24) {
      await delay(100)
      const alert = alertsFixture.find((a) => a.id === alertId)
      if (!alert) throw new Error(`Alert ${alertId} not found`)
      alert.muted = true
      alert.mutedUntil = new Date(Date.now() + muteHours * 3600_000).toISOString()
      return clone(alert)
    },

    async getAlertRules() {
      await delay()
      return clone(alertRulesFixture)
    },
  }
}
