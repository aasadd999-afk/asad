import { ArrowRight, Copy, DoorOpen, Link2, Share2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ReportButton } from '../../components/ReportDialog'
import { StatementEditor } from '../../components/StatementEditor'
import { Timeline } from '../../components/Timeline'
import { Alert, Button, Card, Field, Input, Modal, SectionTitle, Select } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { removeMyEvidenceFiles } from '../../lib/api'
import { formatDate, formatDateTime, timeAgo } from '../../lib/format'
import { friendlyError, supabase } from '../../lib/supabase'
import { isValidEmail } from '../../lib/validation'
import { useCase } from './CaseContext'

export default function Overview() {
  const { bundle, state, reload, myId } = useCase()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const initialDraft = bundle.statements.find((s) => s.kind === 'initial' && s.status === 'draft' && s.author_id === myId)
  const partnerActive = state.partner && !state.partner.left_at
  const waitingTone = state.waitingOn === 'me' || state.waitingOn === 'both'

  const leave = async () => {
    setBusy(true); setError(null)
    try {
      await removeMyEvidenceFiles(user!.id, bundle.case.id)
      const { error } = await supabase.rpc('leave_case', { p_case: bundle.case.id })
      if (error) throw error
      navigate('/dashboard', { replace: true })
    } catch (e) {
      setError(friendlyError(e)); setBusy(false)
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <div className="space-y-8">
        <Card className={waitingTone ? 'border-brass/40 bg-gradient-to-br from-brass-soft/50 to-surface p-6' : 'p-6'}>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
            {state.waitingOn === 'me' ? 'Your next step' : state.waitingOn === 'partner' ? 'Waiting for the other participant' : state.waitingOn === 'both' ? 'Next step — for either of you' : 'Status'}
          </p>
          <p className="mt-2 font-serif text-xl leading-snug">{state.nextAction}</p>
          {state.stage !== 'draft' && state.stage !== 'invite' && state.stage !== 'awaiting_acceptance' && state.stage !== 'partner_left' && (
            <Link to={state.nextHref} className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brass-deep hover:underline">
              Go there <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </Card>

        {initialDraft && (
          <section>
            <SectionTitle>Finish your initial statement</SectionTitle>
            <Card className="p-5 sm:p-6">
              <StatementEditor caseId={bundle.case.id} kind="initial" draft={initialDraft} submitLabel="Submit statement"
                bodyPlaceholder="When … happened, I felt … because …" onSaved={reload}
                confirmText="Once submitted, your statement becomes part of the record and can no longer be edited. After that you can invite your partner." />
            </Card>
          </section>
        )}

        {state.myRole === 'creator' && !state.partner && state.initial?.status === 'submitted' && (
          <InvitePanel />
        )}

        {state.initial?.status === 'submitted' && (
          <section>
            <SectionTitle action={<Link to="discussion" className="text-sm text-muted hover:text-ink">Open statements</Link>}>Statements so far</SectionTitle>
            <Card className="divide-y divide-line">
              {bundle.statements.filter((s) => s.status === 'submitted').map((s) => (
                <Link key={s.id} to={s.kind === 'final' ? 'final' : 'discussion'} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-paper/60">
                  <span className="text-sm"><span className="font-medium">{s.author_id === myId ? 'You' : bundle.participants.find((p) => p.user_id === s.author_id)?.profiles?.display_name}</span>
                    <span className="text-muted"> · {s.kind === 'initial' ? 'initial statement' : s.kind === 'response' ? 'response' : s.kind === 'final' ? 'final statement' : 'further statement'}</span></span>
                  <span className="text-xs text-muted">{formatDate(s.submitted_at)}</span>
                </Link>
              ))}
            </Card>
          </section>
        )}

        <section>
          <SectionTitle>Case history</SectionTitle>
          <Card className="p-5">
            <ol className="space-y-3">
              {[...(bundle.activity ?? [])].reverse().map((a) => (
                <li key={a.id} className="flex justify-between gap-4 text-sm">
                  <span className="text-ink-soft">{a.summary}</span>
                  <time className="shrink-0 text-xs text-muted" dateTime={a.created_at} title={formatDateTime(a.created_at)}>{timeAgo(a.created_at)}</time>
                </li>
              ))}
            </ol>
          </Card>
        </section>
      </div>

      <aside className="space-y-6">
        <Card className="p-5">
          <SectionTitle>Timeline</SectionTitle>
          <Timeline steps={state.timeline} />
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <p className="font-medium">Your choices</p>
          <p className="text-muted">Participation is voluntary. You can step away at any time — leaving ends your access to this case.</p>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button variant="danger" size="sm" icon={<DoorOpen className="h-4 w-4" />} onClick={() => setLeaveOpen(true)}>Leave case</Button>
            {partnerActive && <ReportButton caseId={bundle.case.id} targetType="case" targetId={bundle.case.id} />}
          </div>
        </Card>
      </aside>

      <Modal open={leaveOpen} onClose={() => setLeaveOpen(false)} title="Leave this case?"
        footer={<>
          <Button variant="secondary" onClick={() => setLeaveOpen(false)}>Stay</Button>
          <Button variant="danger" loading={busy} onClick={leave}>Leave case</Button>
        </>}>
        <p>Your access ends immediately and the files you uploaded here are removed.</p>
        {partnerActive
          ? <p>What you have already submitted stays readable to {state.partner?.profiles?.display_name} as part of the shared record. When they also leave, the whole case is permanently deleted. They will be notified that you left.</p>
          : <p>Because nobody else is active in this case, <strong>the case and everything in it will be permanently deleted</strong>.</p>}
        {error && <Alert tone="error">{error}</Alert>}
      </Modal>
    </div>
  )
}

function InvitePanel() {
  const { bundle, state, reload } = useCase()
  const [email, setEmail] = useState('')
  const [days, setDays] = useState('7')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<{ code: string; expires_at: string } | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  const pending = state.pendingInvitation
  const link = created ? `${window.location.origin}/invite/${created.code}` : ''

  const create = async () => {
    if (email && !isValidEmail(email)) return setError('Enter a valid email address, or leave it empty.')
    setBusy(true); setError(null)
    const { data, error } = await supabase.rpc('create_invitation', {
      p_case: bundle.case.id, p_invitee_email: email.trim() || null, p_valid_days: Number(days),
    })
    setBusy(false)
    if (error) return setError(friendlyError(error))
    setCreated((data as { code: string; expires_at: string }[])[0])
    await reload()
  }

  const revoke = async () => {
    if (!pending) return
    setBusy(true)
    const { error } = await supabase.rpc('revoke_invitation', { p_invitation_id: pending.id })
    setBusy(false)
    if (error) return setError(friendlyError(error))
    setCreated(null)
    await reload()
  }

  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(null), 2000) } catch { /* ignore */ }
  }
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'Relationship Court invitation', text: `I'd like us to talk this through properly. Join my private case with code ${created!.code}`, url: link }) } catch { /* cancelled */ }
    } else copy(link, 'link')
  }

  return (
    <section>
      <SectionTitle>Invite your partner</SectionTitle>
      <Card className="space-y-5 p-5 sm:p-6">
        {created ? (
          <>
            <Alert tone="success" title="Invitation ready">Share the link or code privately. It works once, after they sign in, until {formatDate(created.expires_at)}.</Alert>
            <div className="rounded-2xl border border-dashed border-brass/50 bg-brass-soft/40 p-5 text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brass-deep">Invitation code</p>
              <p className="mt-2 select-all font-mono text-2xl tracking-[0.2em] sm:text-3xl">{created.code}</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="secondary" className="flex-1" icon={<Copy className="h-4 w-4" />} onClick={() => copy(created.code, 'code')}>{copied === 'code' ? 'Copied!' : 'Copy code'}</Button>
              <Button variant="secondary" className="flex-1" icon={<Link2 className="h-4 w-4" />} onClick={() => copy(link, 'link')}>{copied === 'link' ? 'Copied!' : 'Copy link'}</Button>
              <Button className="flex-1" icon={<Share2 className="h-4 w-4" />} onClick={share}>Share</Button>
            </div>
            <p className="text-xs text-muted">For your privacy, the code is shown only now. The link reveals nothing about the case until your partner signs in and chooses to accept.</p>
          </>
        ) : pending ? (
          <Alert tone="info" title="Invitation waiting">
            An invitation{pending.invitee_email ? ` for ${pending.invitee_email}` : ''} was created {timeAgo(pending.created_at)} and is valid until {formatDate(pending.expires_at)}.
            The code is only shown once — if you no longer have it, create a new one (the old one stops working).
          </Alert>
        ) : (
          <p className="text-sm text-muted">Create a private, single-use invitation. Your partner signs in (or creates an account), sees who invited them, and decides whether to join.</p>
        )}

        {!created && (
          <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
            <Field label="Partner's email" optional htmlFor="inv-email" hint="If given, only that account can accept and they also get an in-app notice.">
              <Input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Valid for" htmlFor="inv-days">
              <Select id="inv-days" value={days} onChange={(e) => setDays(e.target.value)}>
                <option value="1">1 day</option><option value="3">3 days</option><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days</option>
              </Select>
            </Field>
          </div>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex flex-wrap gap-2">
          {!created && <Button loading={busy} icon={<UserPlus className="h-4 w-4" />} onClick={create}>{pending ? 'Create a new invitation' : 'Create invitation'}</Button>}
          {pending && <Button variant="ghost" disabled={busy} onClick={revoke}>Cancel invitation</Button>}
        </div>
      </Card>
    </section>
  )
}
