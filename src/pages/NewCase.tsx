import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Card, Field, Input, Modal, PageHeader, Select, Textarea } from '../components/ui'
import { CATEGORIES } from '../lib/constants'
import { friendlyError, supabase } from '../lib/supabase'

const GUIDE = [
  'Describe what happened, as specifically as you can.',
  'Say how it felt, using “I” statements.',
  'Avoid labels or guessing their intentions.',
  'Mention what you hope will come from this.',
]

export default function NewCase() {
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('miscommunication')
  const [period, setPeriod] = useState('')
  const [body, setBody] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const titleErr = title.trim().length < 3 ? 'Give the case a short title (at least 3 characters).' : null
  const bodyErr = body.trim().length < 10 ? 'Write at least a few sentences before submitting.' : null

  const save = async (submit: boolean) => {
    setTouched(true)
    if (titleErr || (submit && bodyErr)) return
    setBusy(submit ? 'submit' : 'draft'); setError(null)
    const { data, error } = await supabase.rpc('create_case', {
      p_title: title.trim(), p_description: description.trim(), p_category: category,
      p_incident_period: period.trim(), p_body: body, p_submit: submit,
    })
    setBusy(null); setConfirm(false)
    if (error) return setError(friendlyError(error))
    navigate(`/cases/${data}`, { replace: true })
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!titleErr && !bodyErr) setConfirm(true)
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="New case" title="Open a case">
        Start with your own perspective. Your partner will not see anything until you submit and invite them.
      </PageHeader>
      <form onSubmit={onSubmit} className="space-y-6" noValidate>
        <Card className="space-y-5 p-5 sm:p-6">
          <Field label="Case title" htmlFor="title" error={touched ? titleErr : null} hint="Neutral and short, e.g. “The weekend plans”.">
            <Input id="title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Short description" optional htmlFor="desc" hint="One or two lines of context.">
            <Textarea id="desc" rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Main issue" htmlFor="cat" hint={CATEGORIES.find((c) => c.value === category)?.hint}>
              <Select id="cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </Select>
            </Field>
            <Field label="When did it happen?" optional htmlFor="period" hint="A date or rough period, e.g. “Last weekend”.">
              <Input id="period" maxLength={80} value={period} onChange={(e) => setPeriod(e.target.value)} />
            </Field>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <Field label="Your statement" htmlFor="body" error={touched ? bodyErr : null}
            hint={<span>{body.length.toLocaleString()} / 20,000 characters</span>}>
            <div className="mb-3 rounded-xl bg-paper px-4 py-3 text-sm text-ink-soft">
              <p className="mb-1.5 font-medium text-ink">A few gentle suggestions</p>
              <ul className="list-disc space-y-0.5 pl-5">{GUIDE.map((g) => <li key={g}>{g}</li>)}</ul>
            </div>
            <Textarea id="body" rows={10} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)}
              placeholder="When … happened, I felt … because …" />
          </Field>
        </Card>

        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" loading={busy === 'draft'} onClick={() => save(false)}>Save as draft</Button>
          <Button type="submit" disabled={!!busy}>Submit statement</Button>
        </div>
      </form>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Submit your statement?"
        footer={<>
          <Button variant="secondary" onClick={() => setConfirm(false)}>Keep editing</Button>
          <Button loading={busy === 'submit'} onClick={() => save(true)}>Submit</Button>
        </>}>
        <p>Once submitted, your statement becomes part of the case record and can no longer be edited — by you or anyone else. You can always add clarifications later.</p>
        <p>After submitting, you can invite your partner.</p>
      </Modal>
    </div>
  )
}
