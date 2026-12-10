import { Gavel, HelpCircle, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { StatementBody } from '../../components/StatementCard'
import { Alert, Badge, Card, ButtonLink } from '../../components/ui'
import { categoryLabel, FINAL_SECTIONS } from '../../lib/constants'
import { formatDate, formatDateTime } from '../../lib/format'
import type { Statement } from '../../lib/types'
import { useCase } from './CaseContext'

function Block({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section className="relative border-l border-line pl-6 sm:pl-8">
      <span className="absolute -left-4 top-0 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface font-serif text-sm text-brass">{n}</span>
      <h2 className="text-xl">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  )
}

function Statementish({ s, label }: { s?: Statement; label: (uid?: string | null) => string }) {
  return s ? (
    <Card className="p-5"><p className="mb-3 text-xs text-muted">{label(s.author_id)} · {formatDateTime(s.submitted_at)}</p><StatementBody s={s} /></Card>
  ) : <p className="text-sm text-muted">Not submitted.</p>
}

export default function Hearing() {
  const { bundle, state, nameOf, myId } = useCase()
  const submitted = bundle.statements.filter((s) => s.status === 'submitted')
  const initial = submitted.find((s) => s.kind === 'initial')
  const response = submitted.find((s) => s.kind === 'response')
  const rebuttals = submitted.filter((s) => s.kind === 'rebuttal')
  const keyPoints = bundle.replies.filter((r) => r.kind === 'question' || r.kind === 'clarification')
  const creator = bundle.participants.find((p) => p.role === 'creator')
  const partner = bundle.participants.find((p) => p.role === 'partner')
  const finalOf = (uid?: string) => submitted.find((s) => s.kind === 'final' && s.author_id === uid)
  const finalsDone = state.timeline.find((s) => s.key === 'finals')?.status === 'done'
  const label = (uid?: string | null) => (uid === myId ? 'You' : nameOf(uid))


  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 bg-ink px-6 py-6 text-paper sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C9A96E]">Final hearing · reflection</p>
            <h2 className="mt-1 text-2xl text-paper">{bundle.case.title}</h2>
            <p className="mt-1 text-sm text-paper/70">{categoryLabel(bundle.case.category)}{bundle.case.incident_period ? ` · ${bundle.case.incident_period}` : ''} · opened {formatDate(bundle.case.created_at)}</p>
          </div>
          <Gavel className="hidden h-10 w-10 text-[#C9A96E] sm:block" />
        </div>
        <div className="px-6 py-4 text-sm text-ink-soft">
          This page places both perspectives side by side for reflection. <strong>It is not a verdict.</strong> Nobody is judged, scored or labelled — what happens next is for the two of you to decide together.
        </div>
      </Card>

      {!finalsDone && (
        <Alert tone="info">The full hearing is complete once both final statements are submitted. What is shown below is the record so far.</Alert>
      )}

      <div className="space-y-12 pl-4">
        <Block n="1" title="Original statement"><Statementish s={initial} label={label} /></Block>
        <Block n="2" title="Partner response"><Statementish s={response} label={label} /></Block>
        <Block n="3" title={`Further statements (${rebuttals.length})`}>
          {rebuttals.length ? rebuttals.map((s) => <Statementish key={s.id} s={s} label={label} />) : <p className="text-sm text-muted">None were added.</p>}
        </Block>
        <Block n="4" title="Questions & clarifications raised">
          {keyPoints.length ? (
            <Card className="divide-y divide-line">
              {keyPoints.map((r) => (
                <div key={r.id} className="flex gap-3 px-5 py-3.5">
                  {r.kind === 'question' ? <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate" /> : <Info className="mt-0.5 h-4 w-4 shrink-0 text-brass" />}
                  <div><p className="text-xs text-muted">{label(r.author_id)} · {r.kind === 'question' ? 'Question' : 'Clarification'}</p><p className="prose-statement text-sm">{r.body}</p></div>
                </div>
              ))}
            </Card>
          ) : <p className="text-sm text-muted">No questions or clarifications were marked. See the full discussion on the <Link to="../discussion" className="underline">Statements</Link> tab ({bundle.replies.length} replies).</p>}
        </Block>
        <Block n="5" title="Final statements, side by side">
          {FINAL_SECTIONS.map((sec) => (
            <div key={sec.key}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brass-deep">{sec.label}</p>
              <div className="grid gap-3 md:grid-cols-2">
                {[creator, partner].map((p) => {
                  const f = finalOf(p?.user_id)
                  const text = f?.sections?.[sec.key]?.trim()
                  return (
                    <Card key={p?.user_id ?? 'x'} className="p-4">
                      <p className="mb-1.5 flex items-center justify-between text-xs text-muted">{label(p?.user_id)} {!f && <Badge>Not visible yet</Badge>}</p>
                      <p className={`prose-statement text-sm ${text ? 'text-ink' : 'italic text-muted'}`}>{text || (f ? 'Left blank' : '—')}</p>
                    </Card>
                  )
                })}
              </div>
            </div>
          ))}
        </Block>
      </div>

      {finalsDone && !state.resolved && (
        <Card className="flex flex-col items-center gap-3 p-6 text-center">
          <p className="font-serif text-xl">When you are both ready</p>
          <p className="max-w-md text-sm text-muted">Either of you can propose a next step. Nothing is decided unless you both explicitly accept the same proposal.</p>
          <ButtonLink to="../settlement">Go to settlement</ButtonLink>
        </Card>
      )}
    </div>
  )
}
