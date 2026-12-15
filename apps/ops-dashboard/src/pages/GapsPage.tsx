import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { CompetitorId, GapsQuery } from '../api/types'
import { PageHeader } from '../components/PageHeader'
import { ErrorState, LoadingState } from '../components/LoadingState'
import { StatusBadge } from '../components/StatusBadge'
import { competitorLabel } from '../fixtures/data'
import { useAsync } from '../hooks/useAsync'
import { inr, pct, relativeAge } from '../lib/format'

export function GapsPage() {
  const [competitor, setCompetitor] = useState<CompetitorId | 'all'>('all')
  const [direction, setDirection] = useState<GapsQuery['direction']>('we_higher')
  const [minPct, setMinPct] = useState(5)

  const query = useMemo(
    () => ({ city: 'blr' as const, competitor, direction, minPct }),
    [competitor, direction, minPct],
  )

  const { data, error, loading, reload } = useAsync(() => api.getGaps(query), [query])

  return (
    <div className="page">
      <PageHeader
        title="Price gaps"
        description="Where we are higher or lower vs competitors for the pilot catalog."
      />

      <section className="filters">
        <label>
          Competitor
          <select value={competitor} onChange={(e) => setCompetitor(e.target.value as CompetitorId | 'all')}>
            <option value="all">All</option>
            <option value="blinkit">Blinkit</option>
            <option value="instamart">Instamart</option>
          </select>
        </label>
        <label>
          Direction
          <select
            value={direction}
            onChange={(e) => setDirection(e.target.value as GapsQuery['direction'])}
          >
            <option value="we_higher">We are higher</option>
            <option value="we_lower">We are lower</option>
            <option value="all">All</option>
          </select>
        </label>
        <label>
          Min |gap| %
          <input
            type="number"
            min={0}
            step={1}
            value={minPct}
            onChange={(e) => setMinPct(Number(e.target.value) || 0)}
          />
        </label>
      </section>

      {loading ? <LoadingState label="Loading gaps…" /> : null}
      {error ? <ErrorState message={error} onRetry={reload} /> : null}

      {!loading && !error && data ? (
        <section className="panel">
          <div className="panel-head">
            <h2>
              {data.length} gap{data.length === 1 ? '' : 's'}
            </h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Competitor</th>
                  <th>Own</th>
                  <th>Theirs</th>
                  <th>Gap</th>
                  <th>Match</th>
                  <th>Stock</th>
                  <th>Seen</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr key={`${row.productId}-${row.competitor}`}>
                    <td className="mono">{row.sku}</td>
                    <td>
                      <Link to={`/products/${row.productId}`}>{row.name}</Link>
                      <div className="muted tiny">
                        {row.brand} · {row.category}
                      </div>
                    </td>
                    <td>{competitorLabel(row.competitor)}</td>
                    <td>{inr(row.ownPrice)}</td>
                    <td>{inr(row.competitorPrice)}</td>
                    <td>
                      <StatusBadge
                        tone={
                          row.direction === 'we_higher'
                            ? 'bad'
                            : row.direction === 'we_lower'
                              ? 'ok'
                              : 'neutral'
                        }
                      >
                        {row.gapInr >= 0 ? '+' : ''}
                        {inr(row.gapInr)} ({pct(row.gapPct)})
                      </StatusBadge>
                    </td>
                    <td>
                      <span className="mono">{(row.matchConfidence * 100).toFixed(0)}%</span>
                      <div className="muted tiny">{row.matchMethod}</div>
                    </td>
                    <td>
                      <StatusBadge tone={row.inStock ? 'ok' : 'warn'}>
                        {row.inStock ? 'In stock' : 'OOS'}
                      </StatusBadge>
                    </td>
                    <td>{relativeAge(row.lastObservedAt)}</td>
                  </tr>
                ))}
                {data.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="empty-cell">
                      No gaps match these filters.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  )
}
