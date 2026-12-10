import { ArrowLeft, CalendarDays, FileText, Gavel, Handshake, LayoutList, MessagesSquare, Paperclip } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useParams } from 'react-router-dom'
import { Avatar } from '../../components/Avatar'
import { stageTone } from '../../components/CaseCard'
import { Alert, Badge, cx, Spinner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { loadCaseBundle } from '../../lib/api'
import { deriveCaseState } from '../../lib/caseState'
import { categoryLabel } from '../../lib/constants'
import { friendlyError } from '../../lib/supabase'
import type { CaseBundle } from '../../lib/types'
import { NotFound } from '../Misc'
import { CaseContext, type CaseCtx } from './CaseContext'

const TABS = [
  { to: '', label: 'Overview', icon: LayoutList },
  { to: 'discussion', label: 'Statements', icon: MessagesSquare },
  { to: 'evidence', label: 'Evidence', icon: Paperclip },
  { to: 'final', label: 'Final statements', icon: FileText },
  { to: 'hearing', label: 'Final hearing', icon: Gavel },
  { to: 'settlement', label: 'Settlement', icon: Handshake },
]

export default function CaseLayout() {
  const { caseId } = useParams()
  const { user } = useAuth()
  const [bundle, setBundle] = useState<CaseBundle | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setBundle(await loadCaseBundle(caseId!))
      setError(null)
    } catch (e) {
      setError(friendlyError(e))
      setBundle((b) => (b === undefined ? null : b))
    }
  }, [caseId])

  useEffect(() => { setBundle(undefined); reload() }, [reload])
  useEffect(() => {
    const onFocus = () => reload()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [reload])

  const ctx = useMemo<CaseCtx | null>(() => {
    if (!bundle || !user) return null
    const participantOf = (uid: string | null | undefined) => bundle.participants.find((p) => p.user_id === uid)
    return {
      bundle, myId: user.id, reload, participantOf,
      state: deriveCaseState(bundle, user.id),
      nameOf: (uid) => (uid === user.id ? 'You' : participantOf(uid)?.profiles?.display_name ?? 'Former participant'),
    }
  }, [bundle, user, reload])

  if (bundle === undefined) return <Spinner label="Opening case file" />
  if (!bundle || !ctx) return error ? <Alert tone="error">{error}</Alert> : <NotFound />

  const { state } = ctx
  return (
    <CaseContext.Provider value={ctx}>
      <Link to="/dashboard" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
      <header className="mb-6 animate-rise">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brass">Case file · {categoryLabel(bundle.case.category)}</p>
          <Badge tone={stageTone(state)}>{state.stageLabel}</Badge>
        </div>
        <h1 className="mt-2 text-3xl leading-tight sm:text-4xl">{bundle.case.title}</h1>
        {bundle.case.description && <p className="mt-2 max-w-3xl text-muted">{bundle.case.description}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-soft">
          {bundle.participants.map((p) => (
            <span key={p.user_id} className="flex items-center gap-2">
              <Avatar name={p.profiles?.display_name} path={p.profiles?.avatar_path} size={28} />
              <span>{p.user_id === user!.id ? `${p.profiles?.display_name} (you)` : p.profiles?.display_name}</span>
              <span className="text-xs text-muted">· {p.role === 'creator' ? 'opened the case' : 'invited'}{p.left_at ? ' · left' : ''}</span>
            </span>
          ))}
          {bundle.case.incident_period && <span className="flex items-center gap-1.5 text-muted"><CalendarDays className="h-4 w-4" /> {bundle.case.incident_period}</span>}
        </div>
      </header>

      <nav className="-mx-4 mb-8 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0" aria-label="Case sections">
        <div className="flex min-w-max gap-1">
          {TABS.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === ''}
              className={({ isActive }) => cx('-mb-px flex items-center gap-2 border-b-2 px-3 py-3 text-sm transition-colors',
                isActive ? 'border-brass font-medium text-ink' : 'border-transparent text-muted hover:text-ink')}>
              <Icon className="h-4 w-4" />{label}
            </NavLink>
          ))}
        </div>
      </nav>

      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      <div className="animate-fade"><Outlet /></div>
    </CaseContext.Provider>
  )
}
