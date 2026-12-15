import { Link, useParams } from 'react-router-dom'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../api/client'
import { PageHeader } from '../components/PageHeader'
import { ErrorState, LoadingState } from '../components/LoadingState'
import { StatusBadge } from '../components/StatusBadge'
import { competitorLabel } from '../fixtures/data'
import { useAsync } from '../hooks/useAsync'
import { confidenceLabel, formatWhen, inr, relativeAge } from '../lib/format'

export function ProductDetailPage() {
  const { productId = '' } = useParams()

  const prices = useAsync(() => api.getProductPrices(productId, 'blr'), [productId])
  const history = useAsync(
    () => api.getPriceHistory(productId, { city: 'blr' }),
    [productId],
  )

  if (prices.loading) return <LoadingState label="Loading product…" />
  if (prices.error || !prices.data) {
    return (
      <div className="page">
        <ErrorState message={prices.error ?? 'Product not found'} />
        <p>
          <Link to="/gaps">Back to gaps</Link>
        </p>
      </div>
    )
  }

  const product = prices.data

  return (
    <div className="page">
      <PageHeader
        title={product.name}
        description={`${product.brand} · ${product.sizeLabel}${product.variant ? ` · ${product.variant}` : ''} · ${product.sku}`}
        actions={
          <Link className="btn btn-secondary" to="/gaps">
            ← Gaps
          </Link>
        }
      />

      <section className="product-meta">
        <div>
          <span className="stat-label">Category</span>
          <span>{product.category}</span>
        </div>
        <div>
          <span className="stat-label">GTIN</span>
          <span className="mono">{product.gtin ?? '—'}</span>
        </div>
        <div>
          <span className="stat-label">Our price</span>
          <span className="stat-value">{inr(product.ownPrice)}</span>
          <span className="muted tiny">MRP {inr(product.ownMrp)}</span>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Side-by-side prices</h2>
        </div>
        <div className="compare-grid">
          <article className="compare-card ours">
            <h3>Amzed Reva</h3>
            <p className="price-lg">{inr(product.ownPrice)}</p>
            <p className="muted">Own catalog · {product.cityId.toUpperCase()}</p>
          </article>
          {product.competitors.map((c) => {
            const delta = product.ownPrice - c.currentPrice
            return (
              <article key={c.listingId} className="compare-card">
                <div className="compare-top">
                  <h3>{competitorLabel(c.competitor)}</h3>
                  <StatusBadge tone={c.inStock ? 'ok' : 'warn'}>
                    {c.inStock ? 'In stock' : 'OOS'}
                  </StatusBadge>
                </div>
                <p className="price-lg">{inr(c.currentPrice)}</p>
                <p className={delta > 0 ? 'delta bad' : delta < 0 ? 'delta ok' : 'delta'}>
                  {delta === 0
                    ? 'Price match'
                    : delta > 0
                      ? `We are ${inr(delta)} higher`
                      : `We are ${inr(Math.abs(delta))} lower`}
                </p>
                <p className="muted tiny">{c.title}</p>
                <dl className="mini-dl">
                  <div>
                    <dt>Match</dt>
                    <dd>
                      {confidenceLabel(c.matchConfidence)} ({(c.matchConfidence * 100).toFixed(0)}%) ·{' '}
                      {c.matchMethod}
                      {c.matchLocked ? ' · locked' : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>Observed</dt>
                    <dd title={formatWhen(c.lastObservedAt)}>{relativeAge(c.lastObservedAt)}</dd>
                  </div>
                </dl>
              </article>
            )
          })}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>30-day price history</h2>
          <p className="muted">City-scoped observations (mock)</p>
        </div>
        {history.loading ? <LoadingState label="Loading history…" /> : null}
        {history.error ? <ErrorState message={history.error} onRetry={history.reload} /> : null}
        {history.data && history.data.length > 0 ? (
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={history.data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="rgba(28, 42, 48, 0.08)" vertical={false} />
                <XAxis
                  dataKey="observedAt"
                  tick={{ fill: '#5c6b73', fontSize: 11 }}
                  tickFormatter={(v: string) => v.slice(5)}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fill: '#5c6b73', fontSize: 11 }}
                  width={48}
                  tickFormatter={(v: number) => `₹${v}`}
                />
                <Tooltip
                  formatter={(value) => inr(Number(value))}
                  labelFormatter={(label) => String(label)}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #d5dde1',
                    fontFamily: 'IBM Plex Sans, sans-serif',
                  }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="ownPrice"
                  name="Amzed"
                  stroke="#0f6e56"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="blinkit"
                  name="Blinkit"
                  stroke="#c45c26"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="instamart"
                  name="Instamart"
                  stroke="#1f4e79"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : null}
        {!history.loading && history.data?.length === 0 ? (
          <p className="muted empty-cell">No history for this product yet.</p>
        ) : null}
      </section>
    </div>
  )
}
