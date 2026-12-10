import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Alert, Button, ButtonLink, Card, Spinner } from '../components/ui'
import { useNotifications } from '../context/NotificationsContext'
import { categoryLabel } from '../lib/constants'
import { formatDate } from '../lib/format'
import { friendlyError, supabase } from '../lib/supabase'

interface Preview {
  invitation_id: string
  inviter_name: string
  case_title: string
  category: string
  status: string
  expires_at: string
  is_own_case: boolean
}

export default function Invite() {
  const { code } = useParams()
  const [params] = useSearchParams()
  const invitationId = params.get('id')
  const navigate = useNavigate()
  const { refresh } = useNotifications()
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null)
  const [declined, setDeclined] = useState(false)

  const args = { p_code: code ?? null, p_invitation_id: code ? null : invitationId }

  useEffect(() => {
    supabase.rpc('get_invitation', args).then(({ data, error }) => {
      setLoading(false)
      if (error) setError(friendlyError(error))
      else setPreview((data as Preview[])[0] ?? null)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, invitationId])

  const act = async (accept: boolean) => {
    setBusy(accept ? 'accept' : 'decline'); setError(null)
    const { data, error } = await supabase.rpc(accept ? 'accept_invitation' : 'decline_invitation', args)
    setBusy(null)
    refresh()
    if (error) return setError(friendlyError(error))
    if (accept) navigate(`/cases/${data}`, { replace: true })
    else setDeclined(true)
  }

  if (loading) return <Spinner label="Checking invitation" />

  return (
    <div className="mx-auto max-w-lg py-4">
      <Card className="overflow-hidden">
        <div className="border-b border-dashed border-line bg-paper/60 px-6 py-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brass">Private invitation</p>
          <h1 className="mt-1 text-2xl">{preview ? `${preview.inviter_name} invited you to a case` : 'Invitation'}</h1>
        </div>
        <div className="space-y-5 p-6">
          {error && !preview && (
            <>
              <Alert tone="error">{error}</Alert>
              <ButtonLink to="/join" variant="secondary" className="w-full">Try another code</ButtonLink>
            </>
          )}
          {declined && (
            <Alert tone="success" title="Invitation declined">
              You have declined respectfully. {preview?.inviter_name} has been told, without any message from you.
            </Alert>
          )}
          {preview && !declined && (
            <>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted">Case</dt><dd className="font-medium">{preview.case_title}</dd>
                <dt className="text-muted">Topic</dt><dd>{categoryLabel(preview.category)}</dd>
                <dt className="text-muted">Valid until</dt><dd>{formatDate(preview.expires_at)}</dd>
              </dl>
              {preview.is_own_case ? (
                <Alert tone="info">You are already part of this case. <Link className="underline" to="/dashboard">Go to your dashboard</Link>.</Alert>
              ) : preview.status !== 'pending' ? (
                <Alert tone="warn">This invitation is {preview.status}. Ask {preview.inviter_name} for a new one if you would like to join.</Alert>
              ) : (
                <>
                  <div className="space-y-2 rounded-xl bg-paper px-4 py-3 text-sm text-ink-soft">
                    <p className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brass" /> Joining is completely voluntary. You can leave the case at any time.</p>
                    <p className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brass" /> If you accept, you will be able to read their statement and respond in your own time.</p>
                    <p className="flex gap-2"><XCircle className="mt-0.5 h-4 w-4 shrink-0 text-brass" /> If you decline, they are simply told the invitation was declined.</p>
                  </div>
                  {error && <Alert tone="error">{error}</Alert>}
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button className="flex-1" loading={busy === 'accept'} disabled={!!busy} onClick={() => act(true)}>Accept & join</Button>
                    <Button className="flex-1" variant="secondary" loading={busy === 'decline'} disabled={!!busy} onClick={() => act(false)}>Decline</Button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </Card>
    </div>
  )
}
