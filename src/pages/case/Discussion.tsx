import { CheckCircle2, Clock, FilePlus2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '../../components/Avatar'
import { StatementCard } from '../../components/StatementCard'
import { StatementEditor } from '../../components/StatementEditor'
import { Alert, Button, Card, EmptyState, SectionTitle } from '../../components/ui'
import { RESPONSE_SECTIONS } from '../../lib/constants'
import { friendlyError, supabase } from '../../lib/supabase'
import { useCase } from './CaseContext'

export default function Discussion() {
  const { bundle, state, myId, reload, nameOf, participantOf } = useCase()
  const [showRebuttal, setShowRebuttal] = useState(false)

  const submitted = bundle.statements
    .filter((s) => s.status === 'submitted' && s.kind !== 'final')
    .sort((a, b) => (a.submitted_at ?? '').localeCompare(b.submitted_at ?? ''))
  const responseDraft = bundle.statements.find((s) => s.kind === 'response' && s.status === 'draft' && s.author_id === myId)
  const rebuttalDraft = bundle.statements.filter((s) => s.kind === 'rebuttal' && s.status === 'draft' && s.author_id === myId).at(-1)
  const partnerActive = !!state.partner && !state.partner.left_at
  const meActive = !!state.me && !state.me.left_at
  const open = !state.resolved && meActive && partnerActive
  const needsMyResponse = state.myRole === 'partner' && !state.response && open
  const finalsStarted = bundle.statements.some((s) => s.kind === 'final' && s.status === 'submitted' && s.author_id === myId)

  if (state.initial?.status !== 'submitted') {
    return <EmptyState title="Nothing here yet">The initial statement has not been submitted.</EmptyState>
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="space-y-5">
        {submitted.map((s) => (
          <StatementCard key={s.id} s={s} replies={bundle.replies} timeline={state.timeline} caseId={bundle.case.id}
            participantOf={participantOf} nameOf={nameOf} onChange={reload}
            canReply={open && !!state.response} />
        ))}
      </div>

      {needsMyResponse && (
        <section>
          <SectionTitle>Your response</SectionTitle>
          <Card className="p-5 sm:p-6">
            <Alert tone="info" className="mb-5">
              Take your time. Your draft is private until you submit. The prompts are optional — use what helps.
            </Alert>
            <StatementEditor caseId={bundle.case.id} kind="response" draft={responseDraft} sections={RESPONSE_SECTIONS}
              bodyLabel="Your response" submitLabel="Submit response" onSaved={reload}
              bodyPlaceholder="Thank you for sharing this. From my side…" />
          </Card>
        </section>
      )}

      {state.myRole === 'creator' && !state.response && partnerActive && (
        <Card className="flex items-center gap-3 p-5 text-sm text-muted"><Clock className="h-5 w-5 text-slate" /> Waiting for {state.partner?.profiles?.display_name} to submit their response. There is no time limit.</Card>
      )}

      {state.response && open && (
        <section className="space-y-4">
          {(showRebuttal || rebuttalDraft) ? (
            <>
              <SectionTitle>Add a further statement</SectionTitle>
              <Card className="p-5 sm:p-6">
                <StatementEditor caseId={bundle.case.id} kind="rebuttal" draft={rebuttalDraft} bodyLabel="Further statement"
                  submitLabel="Submit statement" onSaved={async () => { setShowRebuttal(false); await reload() }}
                  bodyPlaceholder="After reading your response, I want to add…" />
              </Card>
            </>
          ) : (
            <Button variant="secondary" icon={<FilePlus2 className="h-4 w-4" />} onClick={() => setShowRebuttal(true)}>Add a further statement</Button>
          )}
          {!finalsStarted && <ReadyPanel />}
        </section>
      )}
    </div>
  )
}

function ReadyPanel() {
  const { bundle, state, reload } = useCase()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const meReady = !!state.me?.ready_for_finals
  const partnerReady = !!state.partner?.ready_for_finals
  const bothReady = meReady && partnerReady

  const toggle = async () => {
    setBusy(true); setError(null)
    const { error } = await supabase.rpc('set_ready_for_finals', { p_case: bundle.case.id, p_ready: !meReady })
    setBusy(false)
    if (error) return setError(friendlyError(error))
    await reload()
  }

  return (
    <Card className="p-5 sm:p-6">
      <p className="font-serif text-lg">Moving towards final statements</p>
      <p className="mt-1 text-sm text-muted">When you both feel heard, mark yourself ready. Final statements open only when <em>both</em> of you are ready — there is no pressure to move on.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {[state.me, state.partner].map((p, i) => p && (
          <div key={p.user_id} className="flex items-center gap-3 rounded-xl bg-paper px-3 py-2.5 text-sm">
            <Avatar name={p.profiles?.display_name} path={p.profiles?.avatar_path} size={28} />
            <span className="flex-1">{i === 0 ? 'You' : p.profiles?.display_name}</span>
            {p.ready_for_finals ? <span className="flex items-center gap-1 text-sage"><CheckCircle2 className="h-4 w-4" /> Ready</span> : <span className="text-muted">Still discussing</span>}
          </div>
        ))}
      </div>
      {error && <Alert tone="error" className="mt-4">{error}</Alert>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {bothReady
          ? <Link to="../final" className="text-sm font-medium text-brass-deep hover:underline">Final statements are open →</Link>
          : <Button variant={meReady ? 'secondary' : 'primary'} loading={busy} onClick={toggle}>{meReady ? 'I want to keep discussing' : "I'm ready for final statements"}</Button>}
      </div>
    </Card>
  )
}
