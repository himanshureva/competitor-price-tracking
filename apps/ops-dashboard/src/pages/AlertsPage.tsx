import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { FiredAlert } from '../api/types'
import { PageHeader } from '../components/PageHeader'
import { ErrorState, LoadingState } from '../components/LoadingState'
import { StatusBadge } from '../components/StatusBadge'
import { competitorLabel } from '../fixtures/data'
import { useAsync } from '../hooks/useAsync'
import { formatWhen, relativeAge } from '../lib/format'

function severityTone(severity: FiredAlert['severity']) {
  if (severity === 'critical') return 'bad' as const
  if (severity === 'warning') return 'warn' as const
  return 'info' as const
}

export function AlertsPage() {
  const alerts = useAsync(() => api.getAlerts('blr'), [])
  const rules = useAsync(() => api.getAlertRules(), [])
  const [busyId, setBusyId] = useState<string | null>(null)

  async function mute(id: string) {
    setBusyId(id)
    try {
      const updated = await api.muteAlert(id, 24)
      alerts.setData((prev) =>
        prev ? prev.map((a) => (a.id === id ? updated : a)) : prev,
      )
    } finally {
      setBusyId(null)
    }
  }

  if (alerts.loading) return <LoadingState label="Loading alerts…" />
  if (alerts.error || !alerts.data) {
    return <ErrorState message={alerts.error ?? 'No data'} onRetry={alerts.reload} />
  }

  const open = alerts.data.filter((a) => !a.muted)
  const muted = alerts.data.filter((a) => a.muted)

  return (
    <div className="page">
      <PageHeader
        title="Alerts"
        description="Fired price and pipeline alerts. Mute noise for 24h without deleting the rule."
        actions={
          <button type="button" className="btn btn-secondary" onClick={alerts.reload}>
            Refresh
          </button>
        }
      />

      <section className="panel">
        <div className="panel-head">
          <h2>Open ({open.length})</h2>
        </div>
        <ul className="alert-list">
          {open.map((a) => (
            <li key={a.id} className="alert-row">
              <div className="alert-main">
                <div className="alert-tags">
                  <StatusBadge tone={severityTone(a.severity)}>{a.severity}</StatusBadge>
                  <StatusBadge tone="neutral">{a.kind.replace('_', ' ')}</StatusBadge>
                  {a.competitor ? (
                    <span className="muted tiny">{competitorLabel(a.competitor)}</span>
                  ) : null}
                </div>
                <h3>{a.title}</h3>
                <p className="muted">{a.detail}</p>
                <p className="tiny muted" title={formatWhen(a.firedAt)}>
                  Fired {relativeAge(a.firedAt)}
                  {a.productId ? (
                    <>
                      {' · '}
                      <Link to={`/products/${a.productId}`}>View product</Link>
                    </>
                  ) : null}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busyId === a.id}
                onClick={() => void mute(a.id)}
              >
                Mute 24h
              </button>
            </li>
          ))}
          {open.length === 0 ? <li className="empty-cell">No open alerts.</li> : null}
        </ul>
      </section>

      {muted.length > 0 ? (
        <section className="panel">
          <div className="panel-head">
            <h2>Muted ({muted.length})</h2>
          </div>
          <ul className="alert-list muted-list">
            {muted.map((a) => (
              <li key={a.id} className="alert-row">
                <div className="alert-main">
                  <h3>{a.title}</h3>
                  <p className="muted">{a.detail}</p>
                  <p className="tiny muted">
                    Muted until {a.mutedUntil ? formatWhen(a.mutedUntil) : '—'} IST
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="panel">
        <div className="panel-head">
          <h2>Alert rules</h2>
          <p className="muted">Read-only preview — CRUD wires to POST /v1/alerts/rules later</p>
        </div>
        {rules.loading ? <LoadingState label="Loading rules…" /> : null}
        {rules.data ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Competitor</th>
                  <th>Min %</th>
                  <th>Min ₹</th>
                  <th>Channel</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rules.data.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td>{r.competitor === 'all' || !r.competitor ? 'All' : competitorLabel(r.competitor)}</td>
                    <td>{r.minGapPct}%</td>
                    <td>₹{r.minGapInr}</td>
                    <td>{r.channel}</td>
                    <td>
                      <StatusBadge tone={r.enabled ? 'ok' : 'neutral'}>
                        {r.enabled ? 'Enabled' : 'Off'}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  )
}
