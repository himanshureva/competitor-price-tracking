import { useState } from 'react'
import { api } from '../api/client'
import type { MatchQueueItem } from '../api/types'
import { PageHeader } from '../components/PageHeader'
import { ErrorState, LoadingState } from '../components/LoadingState'
import { StatusBadge } from '../components/StatusBadge'
import { competitorLabel } from '../fixtures/data'
import { useAsync } from '../hooks/useAsync'
import { inr, relativeAge } from '../lib/format'

function reasonTone(reason: MatchQueueItem['reason']) {
  if (reason === 'unmatched') return 'warn' as const
  if (reason === 'ambiguous') return 'bad' as const
  return 'info' as const
}

export function MatchReviewPage() {
  const { data, error, loading, reload, setData } = useAsync(() => api.getMatchQueue('blr'), [])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  async function act(
    item: MatchQueueItem,
    kind: 'accept' | 'reject' | 'no_equivalent',
    listingId?: string,
  ) {
    setBusyId(item.id)
    setFlash(null)
    try {
      if (kind === 'accept' && listingId) {
        await api.postMatch({ type: 'accept', queueId: item.id, listingId })
        setData((prev) => (prev ? prev.filter((q) => q.id !== item.id) : prev))
        setFlash(`Accepted match for ${item.sku}`)
      } else if (kind === 'reject' && listingId) {
        await api.postMatch({ type: 'reject', queueId: item.id, listingId })
        setData((prev) => {
          if (!prev) return prev
          return prev
            .map((q) =>
              q.id === item.id
                ? { ...q, candidates: q.candidates.filter((c) => c.listingId !== listingId) }
                : q,
            )
            .filter((q) => q.candidates.length > 0 || q.id !== item.id)
        })
        setFlash(`Rejected candidate on ${item.sku}`)
      } else if (kind === 'no_equivalent') {
        await api.postMatch({ type: 'no_equivalent', queueId: item.id })
        setData((prev) => (prev ? prev.filter((q) => q.id !== item.id) : prev))
        setFlash(`Marked ${item.sku} as no competitor equivalent`)
      }
    } catch (err) {
      setFlash(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <LoadingState label="Loading match queue…" />
  if (error || !data) return <ErrorState message={error ?? 'No data'} onRetry={reload} />

  return (
    <div className="page">
      <PageHeader
        title="Match review"
        description="Accept, reject, or mark no-equivalent for low-confidence and ambiguous candidates."
        actions={
          <button type="button" className="btn btn-secondary" onClick={reload}>
            Refresh
          </button>
        }
      />

      {flash ? <p className="flash">{flash}</p> : null}

      {data.length === 0 ? (
        <section className="panel empty-panel">
          <p>Queue is clear for Bengaluru. Nice work.</p>
        </section>
      ) : (
        <div className="queue-list">
          {data.map((item) => (
            <article key={item.id} className="queue-card">
              <header className="queue-card-head">
                <div>
                  <p className="mono tiny">{item.sku}</p>
                  <h2>{item.productName}</h2>
                  <p className="muted">
                    {item.productBrand} · {item.productSize}
                  </p>
                </div>
                <div className="queue-card-meta">
                  <StatusBadge tone={reasonTone(item.reason)}>{item.reason.replace('_', ' ')}</StatusBadge>
                  <span className="muted tiny">Queued {relativeAge(item.queuedAt)}</span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={busyId === item.id}
                    onClick={() => void act(item, 'no_equivalent')}
                  >
                    No equivalent
                  </button>
                </div>
              </header>

              <div className="candidate-grid">
                {item.candidates.map((c) => (
                  <div key={c.listingId} className="candidate">
                    <div className="candidate-top">
                      <strong>{competitorLabel(c.competitor)}</strong>
                      <span className="score">{(c.score * 100).toFixed(0)}%</span>
                    </div>
                    <p>{c.title}</p>
                    <p className="muted tiny">
                      {c.brand} · {c.sizeLabel} · {inr(c.currentPrice)}
                    </p>
                    <p className="reason">{c.reason}</p>
                    <div className="candidate-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busyId === item.id}
                        onClick={() => void act(item, 'accept', c.listingId)}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busyId === item.id}
                        onClick={() => void act(item, 'reject', c.listingId)}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
