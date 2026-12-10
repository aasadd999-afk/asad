import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { safeNext } from '../components/RequireAuth'
import { Alert, Button, Field, Input } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { friendlyError, supabase } from '../lib/supabase'
import { AuthShell } from './AuthShell'

export default function Login() {
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const { user } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (user) return <Navigate to={next} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setError(friendlyError(error))
    else navigate(next, { replace: true })
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your private case files."
      footer={<>New here? <Link className="font-medium text-ink underline-offset-2 hover:underline" to={`/register${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {params.get('confirmed') && <Alert tone="success">Email confirmed. You can sign in now.</Alert>}
        {params.get('deleted') && <Alert tone="success">Your account and your contributions have been permanently deleted.</Alert>}
        {params.get('reset') && <Alert tone="success">Your password was updated. Please sign in.</Alert>}
        {next.startsWith('/invite') && <Alert tone="info">Sign in (or create an account) to view your invitation.</Alert>}
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm text-muted hover:text-ink">Forgot password?</Link>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" loading={busy} className="w-full" disabled={!email || !password}>Sign in</Button>
      </form>
    </AuthShell>
  )
}
