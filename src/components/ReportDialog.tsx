import { Flag } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { REPORT_REASONS } from '../lib/constants'
import { friendlyError, supabase } from '../lib/supabase'
import { Alert, Button, Field, Modal, Select, Textarea } from './ui'

export function ReportButton({ caseId, targetType, targetId, small }: {
  caseId: string; targetType: 'case' | 'statement' | 'reply' | 'evidence' | 'user'; targetId?: string; small?: boolean
}) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('harassment')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setBusy(true); setError(null)
    const { error } = await supabase.from('reports').insert({
      case_id: caseId, reporter_id: user!.id, target_type: targetType, target_id: targetId ?? null, reason, details: details.trim(),
    })
    setBusy(false)
    if (error) setError(friendlyError(error))
    else setDone(true)
  }

  return (
    <>
      <button onClick={() => { setOpen(true); setDone(false) }}
        className={small ? 'inline-flex items-center gap-1 text-xs text-muted hover:text-clay' : 'inline-flex items-center gap-1.5 text-sm text-muted hover:text-clay'}>
        <Flag className={small ? 'h-3 w-3' : 'h-4 w-4'} /> Report
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Report a concern"
        footer={done ? <Button onClick={() => setOpen(false)}>Close</Button> : <>
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="danger" onClick={submit} loading={busy}>Send report</Button>
        </>}>
        {done ? (
          <Alert tone="success" title="Report received">
            Thank you. Reports are reviewed by the people who run this app. The other participant is not told who reported it.
            If you feel unsafe, you can leave the case at any time.
          </Alert>
        ) : (
          <>
            <p>Use this if something in this case is abusive, threatening, or shares private material without consent.</p>
            <Alert tone="warn">If anyone is in immediate danger, contact your local emergency number now — this app cannot send help.</Alert>
            <Field label="What is the concern?" htmlFor="report-reason">
              <Select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
                {REPORT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </Select>
            </Field>
            <Field label="Details" optional htmlFor="report-details">
              <Textarea id="report-details" rows={3} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />
            </Field>
            {error && <Alert tone="error">{error}</Alert>}
          </>
        )}
      </Modal>
    </>
  )
}
