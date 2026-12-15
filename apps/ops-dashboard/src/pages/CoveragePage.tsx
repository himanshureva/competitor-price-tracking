import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { PageHeader } from '../components/PageHeader'
import { ErrorState, LoadingState } from '../components/LoadingState'
import { StatusBadge } from '../components/StatusBadge'
import { competitorLabel } from '../fixtures/data'
import { useAsync } from '../hooks/useAsync'
import { formatWhen, relativeAge } from '../lib/format'
import type { CompetitorHealth } from '../api/types'

function healthTone(status: CompetitorHealth['status']) {
  if (status === 'healthy') return 'ok' as const
  if (status === 'degraded') return 'warn' as const
  return 'bad' as const
}

export function CoveragePage() {
  const { data, error, loading, reload } = useAsync(() => api.getCoverage('blr'), [])

  if (loading) return <LoadingState label="Loading coverage…" />
  if (error || !data) return <ErrorState message={error ?? 'No data'} onRetry={reload} />

  return (
    <div className="page">
      <PageHeader
        title="Coverage & health"
        description="Match rates, fetch freshness, and job success for the pilot city."
        actions={
          <button type="button" className="btn btn-secondary" onClick={reload}>
            Refresh
          </button>
        }
      />

      <section className="stat-strip" aria-label="Summary">
        <div className="stat">
          <span className="stat-label">City</span>
          <span className="stat-value">{data.cityLabel}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Review queue</span>
          <span className="stat-value">
            <Link to="/matches">{data.reviewQueueCount}</Link>
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">Unmatched SKUs</span>
          <span className="stat-value">{data.unmatchedCount}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Open alerts</span>
          <span className="stat-value">
            <Link to="/alerts">{data.alertsOpen}</Link>
          </span>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Competitor coverage</h2>
          <p className="muted">Snapshot {formatWhen(data.generatedAt)} IST</p>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Competitor</th>
                <th>Status</th>
                <th>Match rate</th>
                <th>High-conf matches</th>
                <th>Job success</th>
                <th>Failed (24h)</th>
                <th>Last fetch</th>
              </tr>
            </thead>
            <tbody>
              {data.competitors.map((row) => (
                <tr key={row.competitor}>
                  <td>
                    <strong>{competitorLabel(row.competitor)}</strong>
                  </td>
                  <td>
                    <StatusBadge tone={healthTone(row.status)}>{row.status}</StatusBadge>
                  </td>
                  <td>
                    <div className="meter-cell">
                      <div className="meter" aria-hidden>
                        <span style={{ width: `${Math.min(row.matchRatePct, 100)}%` }} />
                      </div>
                      <span>{row.matchRatePct.toFixed(1)}%</span>
                    </div>
                  </td>
                  <td>
                    {row.matchedHighConfidence}
                    <span className="muted"> / {row.activeProducts}</span>
                  </td>
                  <td>{row.jobSuccessPct.toFixed(1)}%</td>
                  <td>{row.jobsFailed24h}</td>
                  <td title={formatWhen(row.lastFetchAt)}>
                    {relativeAge(row.lastFetchAt)}
                    <div className="muted tiny">{row.lastFetchAgeMinutes} min age</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="hint-row">
        <p>
          Zepto is registered but not enabled for the pilot — coverage stays at 0 until the adapter
          ships. Deep-link into <Link to="/gaps">price gaps</Link> or{' '}
          <Link to="/matches">match review</Link> to act on backlog.
        </p>
      </section>
    </div>
  )
}
