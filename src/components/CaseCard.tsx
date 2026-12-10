import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { categoryLabel } from '../lib/constants'
import type { CaseState } from '../lib/caseState'
import { timeAgo } from '../lib/format'
import type { CaseBundle } from '../lib/types'
import { Avatar } from './Avatar'
import { TimelineBar } from './Timeline'
import { Badge } from './ui'

export function stageTone(state: CaseState) {
  if (state.stage === 'settled') return 'sage' as const
  if (state.stage === 'partner_left') return 'neutral' as const
  if (state.waitingOn === 'me' || state.waitingOn === 'both') return 'brass' as const
  return 'slate' as const
}

export function CaseCard({ bundle, state }: { bundle: CaseBundle; state: CaseState }) {
  const partner = state.partner
  return (
    <Link to={`/cases/${bundle.case.id}`}
      className="group block rounded-2xl border border-line bg-surface p-5 transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lg hover:shadow-ink/5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{categoryLabel(bundle.case.category)}</p>
          <h3 className="mt-1 truncate text-lg">{bundle.case.title}</h3>
        </div>
        <Badge tone={stageTone(state)}>{state.stageLabel}</Badge>
      </div>
      <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{state.nextAction}</p>
      <div className="mt-4"><TimelineBar steps={state.timeline} /></div>
      <div className="mt-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs text-muted">
          <div className="flex -space-x-2">
            {state.me && <Avatar name={state.me.profiles?.display_name} path={state.me.profiles?.avatar_path} size={26} />}
            {partner && <Avatar name={partner.profiles?.display_name} path={partner.profiles?.avatar_path} size={26} />}
          </div>
          <span>{partner ? `with ${partner.profiles?.display_name ?? 'partner'}` : 'Partner not joined yet'} · {timeAgo(bundle.case.updated_at)}</span>
        </div>
        <ChevronRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" />
      </div>
    </Link>
  )
}
