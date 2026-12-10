import { MailCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { safeNext } from '../components/RequireAuth'
import { Alert, Button, Field, Input } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { friendlyError, supabase } from '../lib/supabase'
import { isValidEmail, passwordProblem } from '../lib/validation'
import { AuthShell } from './AuthShell'

export default function Register() {
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const { user } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [agree, setAgree] = useState(false)
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  if (user) return <Navigate to={next} replace />

  const nameErr = name.trim().length < 1 ? 'Please enter the name your partner knows you by.' : name.trim().length > 60 ? 'Use 60 characters or fewer.' : null
  const emailErr = !isValidEmail(email) ? 'Enter a valid email address.' : null
  const pwErr = passwordProblem(password)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (nameErr || emailErr || pwErr || !agree) return
    setBusy(true); setError(null)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name.trim() },
        emailRedirectTo: `${window.location.origin}/login?confirmed=1${next !== '/dashboard' ? `&next=${encodeURIComponent(next)}` : ''}`,
      },
    })
    setBusy(false)
    if (error) return setError(friendlyError(error))
    if (data.session) navigate(next, { replace: true })
    else setSent(true)
  }

  if (sent) {
    return (
      <AuthShell title="Check your inbox" footer={<Link to="/login" className="font-medium text-ink hover:underline">Back to sign in</Link>}>
        <div className="flex flex-col items-center text-center">
          <MailCheck className="h-12 w-12 text-brass" />
          <p className="mt-4 text-sm leading-relaxed text-muted">
            We sent a confirmation link to <strong className="text-ink">{email}</strong>. Open it to activate your account, then sign in.
            If it does not arrive within a few minutes, check your spam folder.
          </p>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Create your account" subtitle="Your account is private. Nobody can see your cases unless you invite them."
      footer={<>Already have an account? <Link className="font-medium text-ink underline-offset-2 hover:underline" to={`/login${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Your name" htmlFor="name" hint="Shown to the other participant in a case. You can change it later." error={touched ? nameErr : null}>
          <Input id="name" autoComplete="given-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Email" htmlFor="email" error={touched ? emailErr : null} hint="Never shown to the other participant.">
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters, with letters and numbers." error={touched ? pwErr : null}>
          <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <label className="flex items-start gap-3 text-sm leading-relaxed text-ink-soft">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-brass)]" />
          <span>I understand this is a private reflection tool — not a court, legal service, or therapy — and I have read the <Link to="/privacy" className="underline">privacy notice</Link>.</span>
        </label>
        {touched && !agree && <p className="text-xs text-clay">Please confirm to continue.</p>}
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" loading={busy} className="w-full">Create account</Button>
      </form>
    </AuthShell>
  )
}
