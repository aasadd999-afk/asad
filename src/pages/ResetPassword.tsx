import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Alert, Button, Field, Input, Spinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { friendlyError, supabase } from '../lib/supabase'
import { passwordProblem } from '../lib/validation'
import { AuthShell } from './AuthShell'

export default function ResetPassword() {
  const { session, loading, signOut } = useAuth()
  const navigate = useNavigate()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (loading) return <Spinner />
  if (!session) {
    return (
      <AuthShell title="Link expired" footer={<Link to="/forgot-password" className="font-medium text-ink hover:underline">Request a new link</Link>}>
        <Alert tone="warn">This reset link is invalid or has expired. Please request a new one.</Alert>
      </AuthShell>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const problem = passwordProblem(pw)
    if (problem) return setError(problem)
    if (pw !== pw2) return setError('The two passwords do not match.')
    setBusy(true); setError(null)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return setError(friendlyError(error))
    await signOut()
    navigate('/login?reset=1', { replace: true })
  }

  return (
    <AuthShell title="Choose a new password">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="New password" htmlFor="pw" hint="At least 8 characters, with letters and numbers.">
          <Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Field label="Confirm new password" htmlFor="pw2">
          <Input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </Field>
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" loading={busy} className="w-full">Update password</Button>
      </form>
    </AuthShell>
  )
}
