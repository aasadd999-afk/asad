import { KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Card, Field, Input, PageHeader } from '../components/ui'
import { formatInviteCode, normalizeInviteCode } from '../lib/validation'

export default function Join() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = normalizeInviteCode(code)
    if (n.length !== 12) return setError('Invitation codes have 12 characters, like ABCD-1234-EFGH.')
    navigate(`/invite/${formatInviteCode(n)}`)
  }

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader eyebrow="Invitation" title="Join with a code">Enter the code (or paste the link) your partner shared with you.</PageHeader>
      <Card className="p-6">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Invitation code" htmlFor="code">
            <Input id="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCD-1234-EFGH"
              className="font-mono tracking-widest" value={code} onChange={(e) => { setCode(e.target.value); setError(null) }} />
          </Field>
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" className="w-full" icon={<KeyRound className="h-4 w-4" />}>Continue</Button>
          <p className="text-center text-xs text-muted">You will see who invited you before deciding. Nothing is shared until you accept.</p>
        </form>
      </Card>
    </div>
  )
}
