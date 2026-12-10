import { EyeOff, Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { StatementBody, AuthorLine } from '../../components/StatementCard'
import { StatementEditor } from '../../components/StatementEditor'
import { Alert, Badge, Card, SectionTitle } from '../../components/ui'
import { FINAL_SECTIONS } from '../../lib/constants'
import { formatDateTime } from '../../lib/format'
import { useCase } from './CaseContext'

export default function FinalStatements() {
  const { bundle, state, myId, reload, participantOf } = useCase()
  const active = bundle.participants.filter((p) => !p.left_at)
  const bothReady = active.length === 2 && active.every((p) => p.ready_for_finals)
  const mine = bundle.statements.find((s) => s.kind === 'final' && s.author_id === myId)
  const theirs = bundle.statements.find((s) => s.kind === 'final' && s.author_id !== myId && s.status === 'submitted')
  const partnerName = state.partner?.profiles?.display_name ?? 'Your partner'

  if (!bothReady && !mine && !theirs) {
    return (
      <Card className="mx-auto max-w-2xl p-8 text-center">
        <Lock className="mx-auto h-8 w-8 text-brass" />
        <h2 className="mt-3 text-2xl">Final statements are not open yet</h2>
        <p className="mt-2 text-sm text-muted">They open once both of you mark the discussion as complete on the <Link to="../discussion" className="underline">Statements</Link> tab. There is no rush.</p>
        <ul className="mx-auto mt-6 max-w-md space-y-2 text-left text-sm text-ink-soft">
          {FINAL_SECTIONS.map((s) => <li key={s.key} className="flex gap-2"><span className="text-brass">—</span>{s.label}</li>)}
        </ul>
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <Alert tone="info">
        Each of you writes a final statement independently. {partnerName}'s statement stays hidden from you until you submit yours — and yours stays hidden from them until they submit theirs.
      </Alert>

      <section>
        <SectionTitle>Your final statement</SectionTitle>
        {mine?.status === 'submitted' ? (
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between"><p className="text-sm text-muted">Submitted {formatDateTime(mine.submitted_at)}</p><Badge tone="sage">Submitted</Badge></div>
            <StatementBody s={mine} />
          </Card>
        ) : state.resolved || !state.me || state.me.left_at ? (
          <Card className="p-5 text-sm text-muted">This case is read-only.</Card>
        ) : (
          <Card className="p-5 sm:p-6">
            <StatementEditor caseId={bundle.case.id} kind="final" draft={mine} sections={FINAL_SECTIONS} hideBody
              submitLabel="Submit final statement" onSaved={reload}
              confirmText={`Once submitted, your final statement cannot be edited. You will then be able to read ${partnerName}'s final statement if they have submitted theirs.`} />
          </Card>
        )}
      </section>

      <section>
        <SectionTitle>{partnerName}'s final statement</SectionTitle>
        {theirs ? (
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <AuthorLine p={participantOf(theirs.author_id)} name={partnerName} isMe={false}><span>{formatDateTime(theirs.submitted_at)}</span></AuthorLine>
              <Badge tone="sage">Submitted</Badge>
            </div>
            <StatementBody s={theirs} />
          </Card>
        ) : (
          <Card className="flex items-start gap-3 p-5 text-sm text-muted">
            <EyeOff className="mt-0.5 h-5 w-5 shrink-0" />
            {mine?.status === 'submitted'
              ? `${partnerName} has not submitted their final statement yet. You will be notified when they do.`
              : `Hidden until you submit yours, so that both statements are written independently.`}
          </Card>
        )}
      </section>

      {state.timeline.find((s) => s.key === 'finals')?.status === 'done' && (
        <Link to="../hearing" className="block rounded-2xl border border-brass/40 bg-brass-soft/40 px-5 py-4 text-center font-medium text-brass-deep hover:bg-brass-soft">
          Both final statements are in — open the final hearing →
        </Link>
      )}
    </div>
  )
}
