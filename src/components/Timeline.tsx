import { Check, Circle, Minus } from 'lucide-react'
import type { TimelineStep } from '../lib/caseState'
import { formatDateTime } from '../lib/format'
import { cx } from './ui'

export function Timeline({ steps, compact = false }: { steps: TimelineStep[]; compact?: boolean }) {
  return (
    <ol className="relative" aria-label="Case timeline">
      {steps.map((s, i) => {
        const last = i === steps.length - 1
        return (
          <li key={s.key} className={cx('relative flex gap-4', !last && (compact ? 'pb-3' : 'pb-5'))}
            aria-current={s.status === 'current' ? 'step' : undefined}>
            {!last && (
              <span aria-hidden className={cx('absolute left-[13px] top-7 bottom-0 w-px',
                s.status === 'done' ? 'bg-brass/50' : 'bg-line-strong/70')} />
            )}
            <span aria-hidden className={cx('relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs transition-colors',
              s.status === 'done' && (s.tone === 'positive' ? 'border-sage bg-sage text-white' : 'border-brass bg-brass text-white'),
              s.status === 'current' && (s.tone === 'negative' ? 'border-clay bg-clay-soft text-clay' : 'border-brass bg-surface text-brass ring-4 ring-brass-soft'),
              s.status === 'pending' && 'border-line-strong bg-surface text-line-strong',
              s.status === 'skipped' && 'border-line bg-paper text-muted')}>
              {s.status === 'done' ? <Check className="h-3.5 w-3.5" strokeWidth={3} />
                : s.status === 'skipped' ? <Minus className="h-3.5 w-3.5" />
                : <Circle className={cx('h-2 w-2', s.status === 'current' && 'fill-current')} />}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cx('text-sm leading-snug',
                s.status === 'done' && 'font-medium text-ink',
                s.status === 'current' && 'font-semibold text-ink',
                (s.status === 'pending' || s.status === 'skipped') && 'text-muted')}>
                {s.label}
                {s.status === 'current' && <span className="ml-2 rounded-full bg-brass-soft px-2 py-0.5 text-[11px] font-medium text-brass-deep">Now</span>}
                {s.status === 'skipped' && <span className="ml-2 text-[11px]">· not needed</span>}
              </p>
              {!compact && (s.at || s.detail) && (
                <p className="mt-0.5 text-xs text-muted">
                  {s.at && s.status !== 'pending' && formatDateTime(s.at)}
                  {s.at && s.detail && s.status !== 'pending' && ' · '}
                  {s.detail}
                </p>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** A thin horizontal progress bar used on dashboard cards. */
export function TimelineBar({ steps }: { steps: TimelineStep[] }) {
  const done = steps.filter((s) => s.status === 'done' || s.status === 'skipped').length
  return (
    <div className="flex gap-1" aria-label={`${done} of ${steps.length} stages complete`} role="img">
      {steps.map((s) => (
        <span key={s.key} className={cx('h-1.5 flex-1 rounded-full',
          s.status === 'done' && 'bg-brass', s.status === 'skipped' && 'bg-brass/30',
          s.status === 'current' && 'bg-brass/60 animate-pulse', s.status === 'pending' && 'bg-line')} />
      ))}
    </div>
  )
}
