import { Bell, CheckCircle2, Clock, FolderOpen, Hourglass, KeyRound, Mail, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CaseCard } from '../components/CaseCard'
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, SectionTitle, Spinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationsContext'
import { loadCaseSummaries, loadPendingInvitations, loadRecentActivity, type PendingInvitation } from '../lib/api'
import { deriveCaseState, type CaseState } from '../lib/caseState'
import { formatDate, greeting, timeAgo } from '../lib/format'
import { friendlyError, supabase } from '../lib/supabase'
import type { CaseBundle } from '../lib/types'

type Item = { bundle: CaseBundle; state: CaseState }

function Stat({ icon, label, value, tone }: { icon: ReactNode; label: string; value: number; tone: string }) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}>{icon}</span>
      <div><p className="font-serif text-2xl leading-none">{value}</p><p className="mt-1 text-xs text-muted">{label}</p></div>
    </Card>
  )
}

export default function Dashboard() {
  const { user, profile } = useAuth()
  const { items: notes, refresh: refreshNotes } = useNotifications()
  const navigate = useNavigate()
  const [cases, setCases] = useState<Item[] | null>(null)
  const [invites, setInvites] = useState<PendingInvitation[]>([])
  const [activity, setActivity] = useState<Awaited<ReturnType<typeof loadRecentActivity>>>([])
  const [error, setError] = useState<string | null>(null)
  const [busyInvite, setBusyInvite] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [summaries, inv, act] = await Promise.all([loadCaseSummaries(), loadPendingInvitations(), loadRecentActivity()])
      setCases(summaries.map((b) => ({ bundle: b, state: deriveCaseState(b, user!.id) })))
      setInvites(inv)
      setActivity(act)
      setError(null)
    } catch (e) {
      setError(friendlyError(e))
      setCases((c) => c ?? [])
    }
  }, [user])

  useEffect(() => { load() }, [load])

  const groups = useMemo(() => {
    const list = cases ?? []
    const open = list.filter((c) => !c.state.completed)
    return {
      mine: open.filter((c) => c.state.waitingOn === 'me' || c.state.waitingOn === 'both'),
      theirs: open.filter((c) => c.state.waitingOn === 'partner'),
      completed: list.filter((c) => c.state.completed),
      open,
    }
  }, [cases])

  const respond = async (inv: PendingInvitation, accept: boolean) => {
    setBusyInvite(inv.invitation_id)
    const { data, error } = accept
      ? await supabase.rpc('accept_invitation', { p_code: null, p_invitation_id: inv.invitation_id })
      : await supabase.rpc('decline_invitation', { p_code: null, p_invitation_id: inv.invitation_id })
    setBusyInvite(null)
    if (error) return setError(friendlyError(error))
    refreshNotes()
    if (accept && data) navigate(`/cases/${data}`)
    else load()
  }

  if (!cases) return <Spinner label="Loading your cases" />

  const name = profile?.display_name?.split(' ')[0] ?? ''

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Dashboard" title={`${greeting()}${name ? `, ${name}` : ''}.`}
        actions={<>
          <ButtonLink to="/join" variant="secondary" icon={<KeyRound className="h-4 w-4" />}>Join with code</ButtonLink>
          <ButtonLink to="/cases/new" icon={<Plus className="h-4 w-4" />}>New case</ButtonLink>
        </>}>
        {groups.mine.length > 0
          ? `There ${groups.mine.length === 1 ? 'is 1 case' : `are ${groups.mine.length} cases`} where the next step is yours — whenever you are ready.`
          : 'Take things at your own pace. Nothing here has a deadline.'}
      </PageHeader>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<FolderOpen className="h-5 w-5" />} label="Active cases" value={groups.open.length} tone="bg-paper-deep text-ink-soft" />
        <Stat icon={<Hourglass className="h-5 w-5" />} label="Waiting for you" value={groups.mine.length} tone="bg-brass-soft text-brass-deep" />
        <Stat icon={<Clock className="h-5 w-5" />} label="Waiting for partner" value={groups.theirs.length} tone="bg-slate-soft text-slate" />
        <Stat icon={<CheckCircle2 className="h-5 w-5" />} label="Completed" value={groups.completed.length} tone="bg-sage-soft text-sage" />
      </div>

      {invites.length > 0 && (
        <section>
          <SectionTitle>Pending invitations</SectionTitle>
          <div className="grid gap-3 md:grid-cols-2">
            {invites.map((inv) => (
              <Card key={inv.invitation_id} className="border-brass/30 p-5">
                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-5 w-5 text-brass" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{inv.inviter_name} invited you to a private case</p>
                    <p className="mt-0.5 truncate text-sm text-muted">“{inv.case_title}” · expires {formatDate(inv.expires_at)}</p>
                    <p className="mt-2 text-xs text-muted">Joining is entirely your choice. You can also leave later.</p>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" loading={busyInvite === inv.invitation_id} onClick={() => respond(inv, true)}>Accept & join</Button>
                      <Button size="sm" variant="secondary" disabled={busyInvite === inv.invitation_id} onClick={() => respond(inv, false)}>Decline</Button>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {(cases.length === 0 && invites.length === 0) ? (
        <EmptyState icon={<FolderOpen className="h-8 w-8" />} title="No cases yet"
          action={<div className="flex flex-wrap justify-center gap-2"><ButtonLink to="/cases/new">Open a case</ButtonLink><ButtonLink to="/join" variant="secondary">Join with a code</ButtonLink></div>}>
          Open a case to describe a disagreement from your side, then invite your partner when you are ready.
        </EmptyState>
      ) : (
        <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
          <div className="space-y-10">
            <CaseGroup title="Waiting for your response" items={groups.mine} empty="Nothing needs your attention right now." />
            <CaseGroup title="Waiting for the other participant" items={groups.theirs} empty="No cases are waiting on your partner." />
            {groups.completed.length > 0 && <CaseGroup title="Completed" items={groups.completed} />}
          </div>
          <aside className="space-y-8">
            <section>
              <SectionTitle action={<Link to="/notifications" className="text-sm text-muted hover:text-ink">All</Link>}>Notifications</SectionTitle>
              <Card className="divide-y divide-line">
                {notes.slice(0, 5).map((n) => (
                  <Link key={n.id} to={n.link ?? '/notifications'} className="flex gap-3 p-3.5 hover:bg-paper/60">
                    <Bell className={`mt-0.5 h-4 w-4 shrink-0 ${n.read_at ? 'text-line-strong' : 'text-brass'}`} />
                    <div className="min-w-0"><p className={`truncate text-sm ${n.read_at ? 'text-muted' : 'font-medium'}`}>{n.title}</p><p className="text-xs text-muted">{timeAgo(n.created_at)}</p></div>
                  </Link>
                ))}
                {notes.length === 0 && <p className="p-4 text-sm text-muted">No notifications yet.</p>}
              </Card>
            </section>
            <section>
              <SectionTitle>Recent activity</SectionTitle>
              <ol className="space-y-3 border-l border-line pl-4">
                {activity.map((a) => (
                  <li key={a.id} className="relative text-sm">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brass/60" />
                    <Link to={`/cases/${a.case_id}`} className="hover:underline">{a.summary}</Link>
                    <p className="text-xs text-muted">{a.cases?.title} · {timeAgo(a.created_at)}</p>
                  </li>
                ))}
                {activity.length === 0 && <li className="text-sm text-muted">No activity yet.</li>}
              </ol>
            </section>
          </aside>
        </div>
      )}
    </div>
  )
}

function CaseGroup({ title, items, empty }: { title: string; items: Item[]; empty?: string }) {
  return (
    <section>
      <SectionTitle>{title} <span className="ml-1 font-sans text-sm font-normal text-muted">({items.length})</span></SectionTitle>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{empty}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((c) => <CaseCard key={c.bundle.case.id} bundle={c.bundle} state={c.state} />)}
        </div>
      )}
    </section>
  )
}
