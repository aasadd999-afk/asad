import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { friendlyError, supabase } from '../lib/supabase'
import type { Statement, StatementKind } from '../lib/types'
import { Alert, Button, Field, Modal, Textarea } from './ui'

interface Props {
  caseId: string
  kind: StatementKind
  draft?: Statement
  bodyLabel?: string
  bodyHelp?: string
  bodyPlaceholder?: string
  sections?: { key: string; label: string; help: string }[]
  hideBody?: boolean
  submitLabel?: string
  confirmText?: string
  onSaved: () => Promise<void> | void
}

export function StatementEditor({
  caseId, kind, draft, bodyLabel = 'Your statement', bodyHelp, bodyPlaceholder, sections = [], hideBody,
  submitLabel = 'Submit', confirmText, onSaved,
}: Props) {
  const { user } = useAuth()
  const [body, setBody] = useState(draft?.body ?? '')
  const [values, setValues] = useState<Record<string, string>>(draft?.sections ?? {})
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  useEffect(() => {
    setBody(draft?.body ?? '')
    setValues(draft?.sections ?? {})
  }, [draft?.id])

  const cleanSections = () =>
    Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim().length > 0).map(([k, v]) => [k, v]))
  const hasSection = Object.values(values).some((v) => v.trim().length > 0)
  const canSubmit = hideBody ? hasSection : body.trim().length >= 10

  const save = async (submit: boolean) => {
    setBusy(submit ? 'submit' : 'draft'); setError(null); setSaved(null)
    const payload = { body: hideBody ? '' : body, sections: cleanSections(), status: submit ? 'submitted' : 'draft' }
    const res = draft
      ? await supabase.from('statements').update(payload).eq('id', draft.id)
      : await supabase.from('statements').insert({ ...payload, case_id: caseId, author_id: user!.id, kind })
    setBusy(null); setConfirm(false)
    if (res.error) return setError(friendlyError(res.error))
    if (!submit) setSaved(`Draft saved at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Only you can see it.`)
    await onSaved()
  }

  return (
    <div className="space-y-5">
      {sections.map((s) => (
        <Field key={s.key} label={s.label} hint={s.help} htmlFor={`sec-${s.key}`} optional={!hideBody}>
          <Textarea id={`sec-${s.key}`} rows={3} maxLength={5000} value={values[s.key] ?? ''}
            onChange={(e) => setValues((v) => ({ ...v, [s.key]: e.target.value }))} />
        </Field>
      ))}
      {!hideBody && (
        <Field label={bodyLabel} hint={bodyHelp ?? `${body.length.toLocaleString()} / 20,000 characters`} htmlFor={`body-${kind}`}>
          <Textarea id={`body-${kind}`} rows={8} maxLength={20000} value={body} placeholder={bodyPlaceholder}
            onChange={(e) => setBody(e.target.value)} />
        </Field>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      {saved && <Alert tone="success">{saved}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {!canSubmit && <p className="text-xs text-muted sm:mr-auto">{hideBody ? 'Write at least one section to submit.' : 'Write at least a few sentences to submit.'}</p>}
        <Button variant="secondary" loading={busy === 'draft'} disabled={!!busy} onClick={() => save(false)}>Save draft</Button>
        <Button disabled={!canSubmit || !!busy} onClick={() => setConfirm(true)}>{submitLabel}</Button>
      </div>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Ready to submit?"
        footer={<>
          <Button variant="secondary" onClick={() => setConfirm(false)}>Keep editing</Button>
          <Button loading={busy === 'submit'} onClick={() => save(true)}>Submit</Button>
        </>}>
        <p>{confirmText ?? 'Once submitted, this becomes part of the shared record and cannot be edited by anyone. You can add clarifications later.'}</p>
      </Modal>
    </div>
  )
}
