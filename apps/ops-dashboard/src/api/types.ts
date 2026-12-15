/** Shared domain types aligned with plan §5 / §8 API shapes. */

export type CompetitorId = 'blinkit' | 'instamart' | 'zepto'

export type MatchMethod = 'gtin' | 'rules' | 'fuzzy' | 'manual' | 'unmatched'

export type CityId = 'blr' | 'del' | 'mum'

export interface CompetitorHealth {
  competitor: CompetitorId
  cityId: CityId
  activeProducts: number
  matchedHighConfidence: number
  matchRatePct: number
  lastFetchAt: string
  lastFetchAgeMinutes: number
  jobSuccessPct: number
  jobsFailed24h: number
  status: 'healthy' | 'degraded' | 'stale'
}

export interface CoverageSummary {
  cityId: CityId
  cityLabel: string
  generatedAt: string
  competitors: CompetitorHealth[]
  unmatchedCount: number
  reviewQueueCount: number
  alertsOpen: number
}

export interface PriceGap {
  productId: string
  sku: string
  name: string
  brand: string
  category: string
  cityId: CityId
  ownPrice: number
  competitor: CompetitorId
  competitorPrice: number
  gapInr: number
  gapPct: number
  direction: 'we_higher' | 'we_lower' | 'equal'
  matchConfidence: number
  matchMethod: MatchMethod
  inStock: boolean
  lastObservedAt: string
}

export interface CompetitorPriceRow {
  competitor: CompetitorId
  listingId: string
  title: string
  currentPrice: number
  mrp: number
  inStock: boolean
  matchConfidence: number
  matchMethod: MatchMethod
  matchLocked: boolean
  lastObservedAt: string
  url?: string
}

export interface ProductPrices {
  productId: string
  sku: string
  name: string
  brand: string
  sizeLabel: string
  variant?: string
  gtin?: string
  category: string
  cityId: CityId
  ownPrice: number
  ownMrp: number
  competitors: CompetitorPriceRow[]
}

export interface PriceHistoryPoint {
  observedAt: string
  ownPrice: number
  blinkit?: number
  instamart?: number
  zepto?: number
}

export interface MatchCandidate {
  listingId: string
  competitor: CompetitorId
  title: string
  brand: string
  sizeLabel: string
  gtin?: string
  currentPrice: number
  score: number
  reason: string
}

export interface MatchQueueItem {
  id: string
  cityId: CityId
  productId: string
  sku: string
  productName: string
  productBrand: string
  productSize: string
  reason: 'unmatched' | 'low_confidence' | 'ambiguous'
  currentConfidence?: number
  currentMethod?: MatchMethod
  candidates: MatchCandidate[]
  queuedAt: string
}

export type MatchAction =
  | { type: 'accept'; queueId: string; listingId: string }
  | { type: 'reject'; queueId: string; listingId: string }
  | { type: 'no_equivalent'; queueId: string }
  | { type: 'unlink'; productId: string; listingId: string }

export type AlertSeverity = 'info' | 'warning' | 'critical'

export interface FiredAlert {
  id: string
  severity: AlertSeverity
  kind: 'price_gap' | 'pipeline_failure' | 'stale_data' | 'match_backlog'
  title: string
  detail: string
  productId?: string
  competitor?: CompetitorId
  cityId: CityId
  firedAt: string
  muted: boolean
  mutedUntil?: string
}

export interface AlertRule {
  id: string
  name: string
  enabled: boolean
  competitor?: CompetitorId | 'all'
  minGapPct: number
  minGapInr: number
  channel: 'slack' | 'email'
}

export interface GapsQuery {
  city?: CityId
  competitor?: CompetitorId | 'all'
  minPct?: number
  direction?: 'we_higher' | 'we_lower' | 'all'
}

export interface HistoryQuery {
  city: CityId
  from?: string
  to?: string
}
