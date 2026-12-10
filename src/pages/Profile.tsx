import { Camera, LogOut, ShieldCheck, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { Alert, Button, Card, Field, Input, Modal, PageHeader, SectionTitle } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { removeMyEvidenceFiles } from '../lib/api'
import { friendlyError, supabase } from '../lib/supabase'
import { checkAvatarFile, passwordProblem } from '../lib/validation'

export default function Profile() {
  const { user, profile, refreshProfile, signOut } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(profile?.display_name ?? '')
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [pwMsg, setPwMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  useEffect(() => { if (profile) setName(profile.display_name) }, [profile?.display_name])
  const [confirmText, setConfirmText] = useState('')
  const [delError, setDelError] = useState<string | null>(null)

  const saveName = async (e: FormEvent) => {
    e.preventDefault()
    const v = name.trim()
    if (v.length < 1 || v.length > 60) return setMsg({ tone: 'error', text: 'Display name must be 1–60 characters.' })
    setBusy('name')
    const { error } = await supabase.from('profiles').update({ display_name: v }).eq('id', user!.id)
    setBusy(null)
    if (error) return setMsg({ tone: 'error', text: friendlyError(error) })
    await refreshProfile()
    setMsg({ tone: 'success', text: 'Display name updated.' })
  }

  const uploadAvatar = async (file: File) => {
    const check = checkAvatarFile(file)
    if (!check.ok) return setMsg({ tone: 'error', text: check.error! })
    setBusy('avatar')
    const path = `${user!.id}/${crypto.randomUUID()}.${check.ext}`
    const { error } = await supabase.storage.from('avatars').upload(path, file, { contentType: check.mime, upsert: false })
    if (error) { setBusy(null); return setMsg({ tone: 'error', text: friendlyError(error) }) }
    const old = profile?.avatar_path
    const { error: e2 } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', user!.id)
    if (!e2 && old) await supabase.storage.from('avatars').remove([old])
    setBusy(null)
    if (e2) return setMsg({ tone: 'error', text: friendlyError(e2) })
    await refreshProfile()
    setMsg({ tone: 'success', text: 'Profile photo updated.' })
  }

  const removeAvatar = async () => {
    if (!profile?.avatar_path) return
    setBusy('avatar')
    await supabase.storage.from('avatars').remove([profile.avatar_path])
    await supabase.from('profiles').update({ avatar_path: null }).eq('id', user!.id)
    await refreshProfile()
    setBusy(null)
  }

  const changePassword = async (e: FormEvent) => {
    e.preventDefault()
    const p = passwordProblem(pw)
    if (p) return setPwMsg({ tone: 'error', text: p })
    if (pw !== pw2) return setPwMsg({ tone: 'error', text: 'The two passwords do not match.' })
    setBusy('pw')
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(null)
    if (error) return setPwMsg({ tone: 'error', text: friendlyError(error) })
    setPw(''); setPw2('')
    setPwMsg({ tone: 'success', text: 'Password changed.' })
  }

  const deleteAccount = async () => {
    setBusy('delete'); setDelError(null)
    try {
      await removeMyEvidenceFiles(user!.id)
      if (profile?.avatar_path) await supabase.storage.from('avatars').remove([profile.avatar_path])
      const { error } = await supabase.rpc('delete_my_account')
      if (error) throw error
      await signOut()
      window.location.replace('/login?deleted=1')
    } catch (e) {
      setDelError(friendlyError(e))
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader eyebrow="Profile & settings" title="Your profile" />

      <Card className="p-6">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <div className="relative">
            <Avatar name={profile?.display_name} path={profile?.avatar_path} size={88} />
            <button onClick={() => fileRef.current?.click()} disabled={busy === 'avatar'}
              className="absolute -bottom-1 -right-1 rounded-full border border-line bg-surface p-2 shadow-sm hover:bg-paper" aria-label="Change profile photo">
              <Camera className="h-4 w-4" />
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); e.target.value = '' }} />
          </div>
          <form onSubmit={saveName} className="w-full flex-1 space-y-3">
            <Field label="Display name" htmlFor="dn" hint="This is how you appear to the other participant.">
              <Input id="dn" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <p className="text-sm text-muted">Email: {user?.email} <span className="text-xs">(private)</span></p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" loading={busy === 'name'}>Save name</Button>
              {profile?.avatar_path && <Button type="button" size="sm" variant="ghost" onClick={removeAvatar} loading={busy === 'avatar'}>Remove photo</Button>}
            </div>
            <p className="text-xs text-muted">Photo: JPG, PNG or WebP, up to 2 MB. Only you and people you share a case with can see it.</p>
          </form>
        </div>
        {msg && <Alert className="mt-4" tone={msg.tone}>{msg.text}</Alert>}
      </Card>

      <section>
        <SectionTitle>Change password</SectionTitle>
        <Card className="p-6">
          <form onSubmit={changePassword} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="New password" htmlFor="npw"><Input id="npw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
              <Field label="Confirm" htmlFor="npw2"><Input id="npw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
            </div>
            {pwMsg && <Alert tone={pwMsg.tone}>{pwMsg.text}</Alert>}
            <Button type="submit" size="sm" variant="secondary" loading={busy === 'pw'}>Update password</Button>
          </form>
        </Card>
      </section>

      <section className="space-y-3">
        <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-brass" /><p className="text-sm">How your information is stored and who can see it.</p></div>
          <Link to="/privacy" className="text-sm font-medium underline-offset-2 hover:underline">Privacy & safety</Link>
        </Card>
        <Button variant="secondary" className="w-full sm:w-auto" icon={<LogOut className="h-4 w-4" />} onClick={async () => { await signOut(); window.location.replace('/login') }}>Sign out</Button>
      </section>

      <section>
        <SectionTitle>Delete account</SectionTitle>
        <Card className="border-clay/25 p-6">
          <p className="text-sm leading-relaxed text-ink-soft">
            Permanently deletes your account, profile photo, uploaded files and everything you wrote. Cases where you are the only participant are deleted.
            In shared cases, the other person keeps their own contributions and is told you left. This cannot be undone.
          </p>
          <Button variant="danger" size="sm" className="mt-4" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleteOpen(true)}>Delete my account</Button>
        </Card>
      </section>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete your account permanently?"
        footer={<>
          <Button variant="secondary" onClick={() => setDeleteOpen(false)}>Cancel</Button>
          <Button variant="danger" disabled={confirmText !== 'DELETE'} loading={busy === 'delete'} onClick={deleteAccount}>Delete permanently</Button>
        </>}>
        <p>This removes your account and your contributions from every case immediately. It cannot be reversed.</p>
        <Field label='Type "DELETE" to confirm' htmlFor="del"><Input id="del" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" /></Field>
        {delError && <Alert tone="error">{delError}</Alert>}
      </Modal>
    </div>
  )
}
