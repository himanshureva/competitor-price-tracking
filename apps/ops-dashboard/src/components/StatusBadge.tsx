import type { ReactNode } from 'react'

type Tone = 'ok' | 'warn' | 'bad' | 'neutral' | 'info'

const toneClass: Record<Tone, string> = {
  ok: 'badge badge-ok',
  warn: 'badge badge-warn',
  bad: 'badge badge-bad',
  neutral: 'badge badge-neutral',
  info: 'badge badge-info',
}

export function StatusBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={toneClass[tone]}>{children}</span>
}
