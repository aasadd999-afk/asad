import { ArrowRight, Eye, Handshake, Lock, MessagesSquare, Scale, ScrollText } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { Wordmark } from '../components/Brand'
import { Timeline } from '../components/Timeline'
import { ButtonLink, Spinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import type { TimelineStep } from '../lib/caseState'

// Illustrative example only — not real data.
const DEMO_STEPS: TimelineStep[] = [
  { key: 'a', label: 'Case Created', status: 'done', detail: 'Opened by you' },
  { key: 'b', label: 'Initial Statement Submitted', status: 'done' },
  { key: 'c', label: 'Invitation Accepted', status: 'done', detail: 'Your partner joined' },
  { key: 'd', label: 'Partner Response Submitted', status: 'done', detail: "Your partner's response" },
  { key: 'e', label: 'Discussion', status: 'current' },
  { key: 'f', label: 'Final Statements', status: 'pending' },
  { key: 'g', label: 'Mutual Settlement', status: 'pending' },
]

const STEPS = [
  { icon: ScrollText, title: 'Open a case', text: 'Describe what happened and how it felt — in your own words, at your own pace. Save a draft until you are ready.' },
  { icon: Handshake, title: 'Invite, never compel', text: 'Your partner receives a private code. They choose whether to join, and can decline or leave at any time.' },
  { icon: MessagesSquare, title: 'Hear each other', text: 'Responses, clarifications and questions are kept in one calm, chronological record that neither person can quietly rewrite.' },
  { icon: Scale, title: 'Reflect, then decide together', text: 'Final statements side by side. Any outcome — reconciliation, time apart or closure — is only recorded when both of you accept it.' },
]

export default function Landing() {
  const { user, loading } = useAuth()
  if (loading) return <Spinner />
  if (user) return <Navigate to="/dashboard" replace />

  return (
    <div className="min-h-dvh overflow-x-hidden">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Wordmark />
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link to="/privacy" className="hidden rounded-lg px-3 py-2 text-sm text-muted hover:text-ink sm:block">Privacy & safety</Link>
          <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-soft hover:text-ink">Sign in</Link>
          <ButtonLink to="/register" size="sm">Get started</ButtonLink>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-4 pb-16 pt-10 sm:px-6 md:grid-cols-[1.15fr_1fr] md:items-center md:pt-20">
        <div className="animate-rise">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
            <Lock className="h-3.5 w-3.5 text-brass" /> Private to the two of you
          </p>
          <h1 className="text-[2.6rem] leading-[1.05] sm:text-6xl">
            A calmer way to work through a <em className="font-normal text-brass">disagreement</em>.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            Relationship Court gives two people a structured, private case file to explain their side, respond with care,
            and decide together what happens next. No verdicts. No winners. Just a fair process.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/register" size="lg" icon={<ArrowRight className="h-4 w-4" />}>Open your first case</ButtonLink>
            <ButtonLink to="/join" size="lg" variant="secondary">I have an invitation code</ButtonLink>
          </div>
          <p className="mt-5 text-xs text-muted">Not a legal service, and not a substitute for counselling or therapy.</p>
        </div>

        <div className="relative animate-rise [animation-delay:120ms]">
          <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-brass-soft/60 paper-grain" />
          <div className="rotate-[-1.5deg] rounded-3xl border border-line bg-surface p-6 shadow-xl shadow-ink/5">
            <div className="mb-5 flex items-start justify-between gap-3 border-b border-dashed border-line pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brass">Case file · Example</p>
                <p className="mt-1 font-serif text-xl">The weekend plans</p>
                <p className="text-xs text-muted">Time and attention · Two partners</p>
              </div>
              <span className="rounded-full bg-slate-soft px-2.5 py-1 text-xs font-medium text-slate">Discussion</span>
            </div>
            <Timeline steps={DEMO_STEPS} compact />
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface/60">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="max-w-xl text-3xl">Four stages, one shared record.</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <div key={title} className="rounded-2xl border border-line bg-surface p-5">
                <div className="mb-4 flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brass-soft text-brass-deep"><Icon className="h-5 w-5" /></span>
                  <span className="font-serif text-3xl text-line-strong">{i + 1}</span>
                </div>
                <h3 className="text-lg">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-16 sm:px-6 md:grid-cols-3">
        {[
          { icon: Scale, t: 'Equal voices', d: 'Both people get the same space, the same prompts and the same tools. The app never decides who is right.' },
          { icon: Eye, t: 'Nothing hidden', d: 'Submitted statements cannot be edited or deleted by anyone, so the record stays honest for both of you.' },
          { icon: Lock, t: 'Genuinely private', d: 'Only the two participants can open a case. Files are stored privately, and either of you can leave at any time.' },
        ].map(({ icon: Icon, t, d }) => (
          <div key={t} className="flex gap-4">
            <Icon className="mt-1 h-5 w-5 shrink-0 text-brass" />
            <div><p className="font-serif text-lg">{t}</p><p className="mt-1 text-sm leading-relaxed text-muted">{d}</p></div>
          </div>
        ))}
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} Relationship Court</p>
          <div className="flex gap-4"><Link to="/privacy" className="hover:text-ink">Privacy & safety</Link><Link to="/login" className="hover:text-ink">Sign in</Link></div>
        </div>
      </footer>
    </div>
  )
}
