import { Download, FileText, ImageIcon, Paperclip, ShieldAlert, StickyNote, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Avatar } from '../../components/Avatar'
import { ReportButton } from '../../components/ReportDialog'
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, SectionTitle, Select, Textarea, cx } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { signedUrl } from '../../lib/api'
import { KIND_LABEL } from '../../lib/constants'
import { formatBytes, formatDateTime } from '../../lib/format'
import { friendlyError, supabase } from '../../lib/supabase'
import type { Evidence as EvidenceRow } from '../../lib/types'
import { checkEvidenceFile, safeFileName } from '../../lib/validation'
import { useCase } from './CaseContext'

export default function Evidence() {
  const { bundle, state, nameOf, participantOf, reload, myId } = useCase()
  const items = bundle.evidence ?? []
  const canAdd = !state.resolved && !!state.me && !state.me.left_at
  const [toDelete, setToDelete] = useState<EvidenceRow | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = async () => {
    if (!toDelete) return
    setBusy(true); setError(null)
    try {
      if (toDelete.storage_path) {
        const { error } = await supabase.storage.from('evidence').remove([toDelete.storage_path])
        if (error) throw error
      }
      const { error } = await supabase.from('evidence').delete().eq('id', toDelete.id)
      if (error) throw error
      setToDelete(null)
      await reload()
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <Alert tone="warn" title="Share with care">
          Supporting material is optional. Only add things you have the right to share. Private messages or images involving others need their consent,
          and nothing should be shared to embarrass or pressure anyone. Never upload intimate images.
        </Alert>
        {items.length === 0 ? (
          <EmptyState icon={<Paperclip className="h-8 w-8" />} title="No supporting material">
            Screenshots, documents or notes can add context — but a case does not need any.
          </EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {items.map((e) => (
              <EvidenceCard key={e.id} e={e} mine={e.uploaded_by === myId} uploader={nameOf(e.uploaded_by)}
                participant={participantOf(e.uploaded_by)} caseId={bundle.case.id}
                statementLabel={e.statement_id ? (() => { const s = bundle.statements.find((x) => x.id === e.statement_id); return s ? `${KIND_LABEL[s.kind]} by ${nameOf(s.author_id)}` : undefined })() : undefined}
                onDelete={() => setToDelete(e)} />
            ))}
          </div>
        )}
      </div>
      <aside>{canAdd ? <AddEvidence /> : <Card className="p-5 text-sm text-muted">This case is read-only now.</Card>}</aside>

      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Remove this item?"
        footer={<><Button variant="secondary" onClick={() => setToDelete(null)}>Keep</Button><Button variant="danger" loading={busy} onClick={remove}>Remove</Button></>}>
        <p>“{toDelete?.title}” will be permanently removed from the case for both of you.</p>
        {error && <Alert tone="error">{error}</Alert>}
      </Modal>
    </div>
  )
}

function EvidenceCard({ e, mine, uploader, participant, caseId, statementLabel, onDelete }: {
  e: EvidenceRow; mine: boolean; uploader: string; participant: ReturnType<ReturnType<typeof useCase>['participantOf']>
  caseId: string; statementLabel?: string; onDelete: () => void
}) {
  const [thumb, setThumb] = useState<string | null>(null)
  const isImage = e.mime_type?.startsWith('image/') && e.mime_type !== 'image/heic'
  useEffect(() => {
    let live = true
    if (isImage && e.storage_path) signedUrl('evidence', e.storage_path, 600).then((u) => live && setThumb(u))
    return () => { live = false }
  }, [e.storage_path, isImage])

  const open = async () => {
    if (!e.storage_path) return
    const url = await signedUrl('evidence', e.storage_path, 300)
    if (url) window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <Card className="flex flex-col overflow-hidden">
      {e.kind === 'file' && (
        <button onClick={open} className={cx('flex h-40 items-center justify-center bg-paper-deep text-muted', thumb && 'bg-ink')} aria-label={`Open ${e.file_name}`}>
          {thumb ? <img src={thumb} alt="" className="h-full w-full object-contain" />
            : e.mime_type?.startsWith('image/') ? <ImageIcon className="h-10 w-10" /> : <FileText className="h-10 w-10" />}
        </button>
      )}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="font-medium leading-snug">{e.title}</p>
          <Badge tone={e.kind === 'note' ? 'brass' : 'slate'}>{e.kind === 'note' ? <><StickyNote className="h-3 w-3" /> Note</> : 'File'}</Badge>
        </div>
        {e.note && <p className="prose-statement mt-2 text-sm text-ink-soft">{e.note}</p>}
        {statementLabel && <p className="mt-2 text-xs text-muted">Relates to: {statementLabel}</p>}
        {e.kind === 'file' && <p className="mt-2 truncate text-xs text-muted">{e.file_name} · {formatBytes(e.size_bytes)}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <span className="flex items-center gap-2 text-xs text-muted">
            <Avatar name={participant?.profiles?.display_name ?? uploader} path={participant?.profiles?.avatar_path} size={22} />
            {mine ? 'You' : uploader} · {formatDateTime(e.created_at)}
          </span>
          <span className="flex items-center gap-3">
            {e.kind === 'file' && <button onClick={open} className="text-muted hover:text-ink" aria-label="Open file"><Download className="h-4 w-4" /></button>}
            {mine ? <button onClick={onDelete} className="text-muted hover:text-clay" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
              : <ReportButton small caseId={caseId} targetType="evidence" targetId={e.id} />}
          </span>
        </div>
      </div>
    </Card>
  )
}

function AddEvidence() {
  const { bundle, reload } = useCase()
  const { user } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<'file' | 'note'>('file')
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [statementId, setStatementId] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState(false)

  const statements = bundle.statements.filter((s) => s.status === 'submitted' || s.author_id === user?.id)

  const pick = (f: File | undefined) => {
    setError(null); setOk(false)
    if (!f) return
    const c = checkEvidenceFile(f)
    if (!c.ok) { setFile(null); return setError(c.error!) }
    setFile(f)
    if (!title) setTitle(safeFileName(f.name).replace(/\.[^.]+$/, '').slice(0, 120))
  }

  const submit = async () => {
    setError(null); setOk(false)
    if (!title.trim()) return setError('Give it a short title.')
    if (kind === 'note' && !note.trim()) return setError('Write the note.')
    if (kind === 'file' && !file) return setError('Choose a file.')
    if (!consent) return setError('Please confirm you have the right to share this.')
    setBusy(true)
    let path: string | null = null
    try {
      let fileFields = {}
      if (kind === 'file' && file) {
        const c = checkEvidenceFile(file)
        if (!c.ok) throw new Error(c.error)
        path = `${bundle.case.id}/${user!.id}/${crypto.randomUUID()}.${c.ext}`
        const up = await supabase.storage.from('evidence').upload(path, file, { contentType: c.mime, upsert: false })
        if (up.error) { path = null; throw up.error }
        fileFields = { storage_path: path, file_name: safeFileName(file.name), mime_type: c.mime, size_bytes: file.size }
      }
      const { error } = await supabase.from('evidence').insert({
        case_id: bundle.case.id, uploaded_by: user!.id, kind, title: title.trim(), note: note.trim(),
        statement_id: statementId || null, ...fileFields,
      })
      if (error) throw error
      setFile(null); setTitle(''); setNote(''); setStatementId(''); setConsent(false); setOk(true)
      if (fileRef.current) fileRef.current.value = ''
      await reload()
    } catch (e) {
      if (path) await supabase.storage.from('evidence').remove([path])
      setError(friendlyError(e))
    } finally { setBusy(false) }
  }

  return (
    <Card className="sticky top-24 space-y-4 p-5">
      <SectionTitle>Add supporting material</SectionTitle>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-paper-deep p-1 text-sm">
        {(['file', 'note'] as const).map((k) => (
          <button key={k} onClick={() => setKind(k)} className={cx('rounded-lg py-2 font-medium transition-colors', kind === k ? 'bg-surface shadow-sm' : 'text-muted')}>
            {k === 'file' ? 'File or image' : 'Written note'}
          </button>
        ))}
      </div>
      {kind === 'file' && (
        <Field label="File" hint="Images, PDF, Word or text files · up to 10 MB · no executable files">
          <input ref={fileRef} type="file" className="hidden" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,application/pdf,text/plain,.doc,.docx"
            onChange={(e) => pick(e.target.files?.[0])} />
          <button onClick={() => fileRef.current?.click()} className="flex w-full items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-4 text-left text-sm hover:border-brass">
            <Upload className="h-5 w-5 text-brass" />
            <span className="min-w-0 truncate">{file ? `${file.name} (${formatBytes(file.size)})` : 'Choose a file…'}</span>
          </button>
        </Field>
      )}
      <Field label="Title" htmlFor="ev-title"><Input id="ev-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label={kind === 'note' ? 'Note' : 'Explanation'} optional={kind === 'file'} htmlFor="ev-note" hint="What does this show, and why does it matter to you?">
        <Textarea id="ev-note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Field label="Relates to" optional htmlFor="ev-stmt">
        <Select id="ev-stmt" value={statementId} onChange={(e) => setStatementId(e.target.value)}>
          <option value="">The case in general</option>
          {statements.map((s) => <option key={s.id} value={s.id}>{KIND_LABEL[s.kind]}{s.status === 'draft' ? ' (draft)' : ''}</option>)}
        </Select>
      </Field>
      <label className="flex items-start gap-3 rounded-xl bg-paper px-3 py-3 text-xs leading-relaxed text-ink-soft">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-brass)]" />
        <span><ShieldAlert className="mr-1 inline h-3.5 w-3.5 text-brass" />I have the right to share this, it respects the privacy of everyone involved, and it is not shared to embarrass or pressure anyone.</span>
      </label>
      {error && <Alert tone="error">{error}</Alert>}
      {ok && <Alert tone="success">Added. Only the two of you can see it.</Alert>}
      <Button className="w-full" loading={busy} onClick={submit}>Add to case</Button>
    </Card>
  )
}
