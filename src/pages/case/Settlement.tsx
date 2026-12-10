import { CheckCircle2, Handshake, Lock, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Badge, Button, Card, Field, Modal, SectionTitle, Textarea, cx } from '../../components/ui'
import { SETTLEMENT_OPTIONS, settlementLabel } from '../../lib/constants'
import { formatDateTime } from '../../lib/format'
import { friendlyError, supabase } from '../../lib/supabase'
import type { Proposal, SettlementOption } from '../../lib/types'
import { useCase } from './CaseContext'

const STATUS_TONE = { pending: 'brass', accepted: 'sage', declined: 'clay', withdrawn: 'neutral' } as const
const STATUS_LABEL = { pending: 'Awaiting response', accepted: 'Mutually accepted', declined: 'Not accepted', withdrawn: 'Withdrawn' } as const

export default function Settlement() {
  const { bundle, state, myId, reload, nameOf } = useCase()
  const finalsDone = state.timeline.find((s) => s.key === 'finals')?.status === 'done'
  const proposals = [...bundle.proposals].sort((a, b) => b.created_at.localeCompare(a.created_at))
  const pending = proposals.find((p) => p.status === 'pending')
  const canPropose = finalsDone && !pending && !state.resolved && !!state.partner && !state.partner.left_at && !state.me?.left_at
  const accepted = proposals.find((p) => p.status === 'accepted' && (p.option === 'reconciliation' || p.option === 'closure'))

  if (!finalsDone) {
    return (
      <Card className="mx-auto max-w-2xl p-8 text-center">
        <Lock className="mx-auto h-8 w-8 text-brass" />
        <h2 className="mt-3 text-2xl">Settlement opens after both final statements</h2>
        <p className="mt-2 text-sm text-muted">Once you have both written your <Link to="../final" className="underline">final statements</Link> and reviewed the hearing, either of you can propose a way forward.</p>
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {accepted && (
        <Card className="border-sage/40 bg-sage-soft/50 p-6 text-center">
          <Handshake className="mx-auto h-10 w-10 text-sage" />
          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-sage">Mutually accepted</p>
          <h2 className="mt-1 text-2xl">{settlementLabel(accepted.option)}</h2>
          {accepted.conditions && <p className="prose-statement mx-auto mt-3 max-w-lg text-sm text-ink-soft">{accepted.conditions}</p>}
          <p className="mt-3 text-xs text-muted">Both of you explicitly accepted this on {formatDateTime(accepted.resolved_at)}. The case is now a read-only record.</p>
        </Card>
      )}

      {!accepted && (
        <Alert tone="info">
          Each of you is free to propose, accept, or decline — and to take as long as you need. A proposal only counts as agreed when <strong>both</strong> of you explicitly accept the same one.
        </Alert>
      )}

      {pending && <PendingProposal p={pending} mine={pending.proposed_by === myId} proposer={nameOf(pending.proposed_by)} onChange={reload} />}

      {canPropose && <ProposeForm onDone={reload} />}

      {proposals.filter((p) => p !== pending).length > 0 && (
        <section>
          <SectionTitle>History</SectionTitle>
          <div className="space-y-3">
            {proposals.filter((p) => p !== pending).map((p) => (
              <Card key={p.id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{settlementLabel(p.option)}</p>
                  <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted">Proposed by {p.proposed_by === myId ? 'you' : nameOf(p.proposed_by)} · {formatDateTime(p.created_at)}</p>
                {p.conditions && <p className="prose-statement mt-3 text-sm text-ink-soft">{p.conditions}</p>}
                <Responses p={p} />
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function Responses({ p }: { p: Proposal }) {
  const { nameOf, myId } = useCase()
  const rs = p.settlement_responses.filter((r) => r.responder_id !== p.proposed_by)
  if (!rs.length) return null
  return (
    <ul className="mt-3 space-y-1.5 border-t border-line pt-3">
      {rs.map((r) => (
        <li key={r.responder_id} className="flex gap-2 text-sm">
          {r.decision === 'accept' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-clay" />}
          <span><strong className="font-medium">{r.responder_id === myId ? 'You' : nameOf(r.responder_id)}</strong> {r.decision === 'accept' ? 'accepted' : 'declined'}{r.note ? ` — “${r.note}”` : ''}</span>
        </li>
      ))}
    </ul>
  )
}

function PendingProposal({ p, mine, proposer, onChange }: { p: Proposal; mine: boolean; proposer: string; onChange: () => Promise<void> }) {
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState<'accept' | 'decline' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const respond = async () => {
    setBusy(true); setError(null)
    const { error } = await supabase.rpc('respond_settlement', { p_proposal: p.id, p_decision: confirm, p_note: note })
    setBusy(false); setConfirm(null)
    if (error) return setError(friendlyError(error))
    await onChange()
  }
  const withdraw = async () => {
    setBusy(true); setError(null)
    const { error } = await supabase.rpc('withdraw_settlement', { p_proposal: p.id })
    setBusy(false)
    if (error) return setError(friendlyError(error))
    await onChange()
  }

  return (
    <Card className="border-brass/40 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brass">{mine ? 'Your proposal' : `Proposal from ${proposer}`}</p>
        <Badge tone="brass">Awaiting response</Badge>
      </div>
      <h2 className="mt-2 text-2xl">{settlementLabel(p.option)}</h2>
      <p className="mt-1 text-sm text-muted">{SETTLEMENT_OPTIONS.find((o) => o.value === p.option)?.description}</p>
      {p.conditions && (
        <div className="mt-4 rounded-xl bg-paper px-4 py-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted">Conditions & suggestions</p><p className="prose-statement mt-1 text-sm">{p.conditions}</p></div>
      )}
      <p className="mt-3 text-xs text-muted">Proposed {formatDateTime(p.created_at)}</p>
      {error && <Alert tone="error" className="mt-4">{error}</Alert>}
      {mine ? (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted">Waiting for {proposer === 'You' ? 'your partner' : 'a response'}. You can withdraw this at any time.</p>
          <Button variant="ghost" size="sm" loading={busy} onClick={withdraw}>Withdraw proposal</Button>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          <Field label="Your note" optional htmlFor="resp-note" hint="Your own conditions, thoughts or reasons — shared with them.">
            <Textarea id="resp-note" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="flex-1" variant="brass" onClick={() => setConfirm('accept')}>Accept</Button>
            <Button className="flex-1" variant="secondary" onClick={() => setConfirm('decline')}>Decline</Button>
          </div>
          <p className="text-xs text-muted">Not sure yet? You do not have to respond now. Declining simply means this proposal is not agreed — either of you can propose something different.</p>
        </div>
      )}
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={confirm === 'accept' ? `Accept “${settlementLabel(p.option)}”?` : 'Decline this proposal?'}
        footer={<><Button variant="secondary" onClick={() => setConfirm(null)}>Go back</Button><Button variant={confirm === 'accept' ? 'brass' : 'primary'} loading={busy} onClick={respond}>{confirm === 'accept' ? 'Yes, I accept' : 'Decline'}</Button></>}>
        {confirm === 'accept'
          ? <p>Only accept if this is genuinely what you want. {p.option === 'reconciliation' || p.option === 'closure' ? 'Once both of you have accepted, the case becomes a read-only record.' : 'You can still continue talking afterwards.'}</p>
          : <p>The proposal will be marked as not accepted. That is completely okay — you can keep talking or suggest a different option.</p>}
      </Modal>
    </Card>
  )
}

function ProposeForm({ onDone }: { onDone: () => Promise<void> }) {
  const { bundle } = useCase()
  const [option, setOption] = useState<SettlementOption | null>(null)
  const [conditions, setConditions] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const propose = async () => {
    if (!option) return
    setBusy(true); setError(null)
    const { error } = await supabase.rpc('propose_settlement', { p_case: bundle.case.id, p_option: option, p_conditions: conditions })
    setBusy(false)
    if (error) return setError(friendlyError(error))
    setOption(null); setConditions('')
    await onDone()
  }

  return (
    <section>
      <SectionTitle>Propose a way forward</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        {SETTLEMENT_OPTIONS.map((o) => (
          <button key={o.value} onClick={() => setOption(o.value)}
            className={cx('rounded-2xl border p-4 text-left transition-all', option === o.value ? 'border-brass bg-brass-soft/50 ring-2 ring-brass/20' : 'border-line bg-surface hover:border-line-strong')}
            aria-pressed={option === o.value}>
            <p className="font-serif text-lg">{o.label}</p>
            <p className="mt-1 text-sm text-muted">{o.description}</p>
          </button>
        ))}
      </div>
      {option && (
        <Card className="mt-4 space-y-4 p-5">
          <Field label="Your conditions or suggestions" optional htmlFor="conditions" hint="For example: weekly check-ins, two weeks of space, how you will communicate.">
            <Textarea id="conditions" rows={3} maxLength={3000} value={conditions} onChange={(e) => setConditions(e.target.value)} />
          </Field>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOption(null)}>Cancel</Button>
            <Button loading={busy} onClick={propose}>Share proposal</Button>
          </div>
        </Card>
      )}
    </section>
  )
}
