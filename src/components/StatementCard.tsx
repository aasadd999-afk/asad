import { CornerDownRight, HelpCircle, Info, MessageSquareReply } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'
import { stageAt, type TimelineStep } from '../lib/caseState'
import { KIND_LABEL, KIND_STAGE, REPLY_KINDS, RESPONSE_SECTIONS, FINAL_SECTIONS } from '../lib/constants'
import { formatDateTime } from '../lib/format'
import { friendlyError, supabase } from '../lib/supabase'
import type { Participant, Reply, Statement } from '../lib/types'
import { Avatar } from './Avatar'
import { ReportButton } from './ReportDialog'
import { Alert, Badge, Button, Card, cx, Select, Textarea } from './ui'

export function StatementBody({ s }: { s: Statement }) {
  const defs = s.kind === 'final' ? FINAL_SECTIONS : s.kind === 'response' ? RESPONSE_SECTIONS : []
  const filled = defs.filter((d) => (s.sections?.[d.key] ?? '').trim())
  return (
    <div className="space-y-4">
      {s.body?.trim() && <p className="prose-statement text-[15px] text-ink">{s.body}</p>}
      {filled.map((d) => (
        <div key={d.key} className="rounded-xl border-l-2 border-brass/40 bg-paper/60 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-brass-deep">{d.label}</p>
          <p className="prose-statement mt-1 text-[15px] text-ink">{s.sections![d.key]}</p>
        </div>
      ))}
    </div>
  )
}

export function AuthorLine({ p, name, isMe, children }: { p?: Participant; name: string; isMe: boolean; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar name={p?.profiles?.display_name ?? name} path={p?.profiles?.avatar_path} size={36} />
      <div className="min-w-0">
        <p className="text-sm font-medium">{isMe ? `${p?.profiles?.display_name ?? 'You'} (you)` : name}</p>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">{children}</div>
      </div>
    </div>
  )
}

interface CardProps {
  s: Statement
  replies: Reply[]
  timeline: TimelineStep[]
  caseId: string
  participantOf: (uid: string | null | undefined) => Participant | undefined
  nameOf: (uid: string | null | undefined) => string
  canReply: boolean
  onChange: () => Promise<void>
}

export function StatementCard({ s, replies, timeline, caseId, participantOf, nameOf, canReply, onChange }: CardProps) {
  const { user } = useAuth()
  const [composer, setComposer] = useState<{ parent: Reply | null } | null>(null)
  const isMe = s.author_id === user?.id
  const thread = replies.filter((r) => r.statement_id === s.id)
  const byId = new Map(thread.map((r) => [r.id, r]))

  return (
    <Card as="article" className={cx('overflow-hidden', s.status === 'draft' && 'border-dashed')}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-paper/40 px-5 py-4">
        <AuthorLine p={participantOf(s.author_id)} name={nameOf(s.author_id)} isMe={isMe}>
          <span>{KIND_LABEL[s.kind]}</span>·<span>{formatDateTime(s.submitted_at ?? s.created_at)}</span>
        </AuthorLine>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="neutral">Stage: {KIND_STAGE[s.kind]}</Badge>
          {s.status === 'submitted' ? <Badge tone="sage">Submitted</Badge> : <Badge tone="brass">Draft · only you</Badge>}
        </div>
      </div>
      <div className="px-5 py-5"><StatementBody s={s} /></div>

      {(thread.length > 0 || canReply) && (
        <div className="border-t border-line bg-paper/30 px-5 py-4">
          {thread.length > 0 && (
            <ul className="space-y-4">
              {thread.map((r) => {
                const parent = r.parent_reply_id ? byId.get(r.parent_reply_id) : undefined
                const mine = r.author_id === user?.id
                return (
                  <li key={r.id} className="flex gap-3">
                    <Avatar name={participantOf(r.author_id)?.profiles?.display_name} path={participantOf(r.author_id)?.profiles?.avatar_path} size={28} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <span className="text-sm font-medium text-ink">{mine ? 'You' : nameOf(r.author_id)}</span>
                        {r.kind && r.kind !== 'reply' && (
                          <Badge tone={r.kind === 'question' ? 'slate' : 'brass'}>
                            {r.kind === 'question' ? <HelpCircle className="h-3 w-3" /> : <Info className="h-3 w-3" />}
                            {r.kind === 'question' ? 'Question' : 'Clarification'}
                          </Badge>
                        )}
                        <span>{formatDateTime(r.created_at)}</span>·<span>Stage: {stageAt(timeline, r.created_at)}</span>·<span>Submitted</span>
                      </div>
                      {parent && (
                        <p className="mt-1.5 flex items-start gap-1.5 border-l-2 border-line-strong pl-2 text-xs text-muted">
                          <CornerDownRight className="mt-0.5 h-3 w-3 shrink-0" /> replying to {parent.author_id === user?.id ? 'you' : nameOf(parent.author_id)}: “{(parent.body ?? '').slice(0, 90)}{(parent.body ?? '').length > 90 ? '…' : ''}”
                        </p>
                      )}
                      <p className="prose-statement mt-1 text-sm text-ink">{r.body}</p>
                      <div className="mt-1.5 flex gap-4">
                        {canReply && <button onClick={() => setComposer({ parent: r })} className="text-xs text-muted hover:text-ink">Reply</button>}
                        {!mine && <ReportButton small caseId={caseId} targetType="reply" targetId={r.id} />}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {canReply && !composer && (
            <div className={cx('flex items-center justify-between', thread.length > 0 && 'mt-4')}>
              <Button variant="ghost" size="sm" icon={<MessageSquareReply className="h-4 w-4" />} onClick={() => setComposer({ parent: null })}>
                Respond to this statement
              </Button>
              {!isMe && <ReportButton small caseId={caseId} targetType="statement" targetId={s.id} />}
            </div>
          )}
          {!canReply && !isMe && thread.length === 0 && (
            <div className="flex justify-end"><ReportButton small caseId={caseId} targetType="statement" targetId={s.id} /></div>
          )}
          {composer && (
            <ReplyComposer caseId={caseId} statementId={s.id} parent={composer.parent}
              parentName={composer.parent ? (composer.parent.author_id === user?.id ? 'yourself' : nameOf(composer.parent.author_id)) : undefined}
              onCancel={() => setComposer(null)} onDone={async () => { setComposer(null); await onChange() }} />
          )}
        </div>
      )}
    </Card>
  )
}

function ReplyComposer({ caseId, statementId, parent, parentName, onCancel, onDone }: {
  caseId: string; statementId: string; parent: Reply | null; parentName?: string; onCancel: () => void; onDone: () => Promise<void>
}) {
  const { user } = useAuth()
  const [kind, setKind] = useState<'reply' | 'clarification' | 'question'>('reply')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async () => {
    if (!body.trim()) return
    setBusy(true); setError(null)
    const { error } = await supabase.from('replies').insert({
      case_id: caseId, statement_id: statementId, parent_reply_id: parent?.id ?? null, author_id: user!.id, kind, body: body.trim(),
    })
    setBusy(false)
    if (error) return setError(friendlyError(error))
    setBody('')
    await onDone()
  }

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-line bg-surface p-4">
      {parent && <p className="text-xs text-muted">Replying to {parentName}</p>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Select aria-label="Type of reply" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="sm:w-44">
          {REPLY_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </Select>
        <Textarea aria-label="Your reply" rows={3} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)}
          placeholder={kind === 'question' ? 'What would you like to understand better?' : kind === 'clarification' ? 'What would you like to clarify?' : 'Write a considered reply…'} />
      </div>
      <p className="text-xs text-muted">Replies are posted immediately and cannot be edited afterwards.</p>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button size="sm" loading={busy} disabled={!body.trim()} onClick={send}>Post</Button>
      </div>
    </div>
  )
}
