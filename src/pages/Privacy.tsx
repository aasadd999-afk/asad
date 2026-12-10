import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Wordmark } from '../components/Brand'
import { useAuth } from '../context/AuthContext'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-7">
      <h2 className="text-xl">{title}</h2>
      <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-ink-soft [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-1.5">{children}</div>
    </section>
  )
}

export default function Privacy({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth()
  return (
    <div className={embedded ? '' : 'min-h-dvh'}>
      {!embedded && (
        <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Wordmark />
          <Link to={user ? '/dashboard' : '/'} className="flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" /> Back</Link>
        </header>
      )}
      <article className="mx-auto max-w-3xl px-4 pb-20 pt-6 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brass">Privacy & safety</p>
        <h1 className="mt-1 text-4xl">How your information is handled</h1>
        <p className="mt-3 text-muted">Plain-language notice. Last updated 10 December 2026.</p>

        <Section title="What this app is — and is not">
          <p>Relationship Court is a private, structured space for two people to explain their perspectives and decide together what happens next.
            It is <strong>not</strong> a court, does not give legal judgments, and is not counselling or therapy. It never declares a winner,
            never labels anyone, and never forces any outcome.</p>
          <p>Participation is always voluntary. You can decline an invitation, and either person can leave a case at any time.</p>
        </Section>

        <Section title="What we store">
          <ul>
            <li><strong>Account:</strong> your email address, a securely hashed password (handled by our authentication provider, never stored by the app itself), your display name and optional profile photo.</li>
            <li><strong>Case content:</strong> case titles and descriptions, statements, replies, final statements, settlement proposals and responses.</li>
            <li><strong>Supporting material:</strong> files and notes you choose to attach, with your explanation.</li>
            <li><strong>Case history:</strong> a timeline of events (for example "response submitted") and in-app notifications.</li>
            <li><strong>Reports:</strong> any concern you report about content in a case.</li>
          </ul>
          <p>We do not track your location, read your device, use advertising trackers, or sell any data.</p>
        </Section>

        <Section title="Who can see it">
          <ul>
            <li>A case can only be opened by its <strong>two participants</strong> while they remain in it. This is enforced by the database itself (row-level security), not just by the app screens.</li>
            <li><strong>Drafts</strong> are visible only to their author until submitted.</li>
            <li>Your partner's <strong>final statement</strong> stays hidden from you until you submit your own, so both are written independently.</li>
            <li>Your <strong>email address</strong> is never shown to the other participant. They see your display name and photo.</li>
            <li>Files are stored in private storage and opened through short-lived secure links. There is no public gallery.</li>
            <li>The people who operate this app's hosting account (database administrators) can technically access stored data, and review submitted reports. They do not browse cases.</li>
          </ul>
        </Section>

        <Section title="The record is permanent while the case exists">
          <p>Once you submit a statement or reply, it cannot be edited or deleted by anyone — including you — so neither person can quietly change what was said.
            If you need to correct something, add a clarification.</p>
        </Section>

        <Section title="Sharing screenshots, messages and photos">
          <p>Only attach material you have the right to share. Private messages or images involving other people should only be shared with their consent,
            and never to embarrass, threaten or pressure anyone. Intimate images must never be uploaded. Content that does this can be reported.</p>
        </Section>

        <Section title="Leaving, deleting and retention">
          <ul>
            <li><strong>Leaving a case:</strong> your access ends immediately and the files you uploaded to it are removed. What you already submitted stays readable to the other participant (it is part of a shared record), until they also leave.</li>
            <li><strong>When both people have left</strong> (or the only participant leaves), the case and everything in it is permanently deleted.</li>
            <li><strong>Deleting your account</strong> (Profile → Delete account) permanently removes your profile, your photo, your files, and everything you wrote, including replies others made directly to your statements. Cases you were alone in are deleted. The other participant keeps their own contributions and is notified that you left.</li>
            <li>Deletion takes effect immediately in the live database. Encrypted backups kept by the hosting provider expire on their normal schedule.</li>
          </ul>
        </Section>

        <Section title="Your safety">
          <p>If you feel unsafe, threatened, or pressured, you do not have to continue. Leave the case, and reach out to someone you trust.
            <strong> If anyone is in immediate danger, contact your local emergency number.</strong> This app cannot send help.</p>
          <p>Use the <strong>Report</strong> option on any case, statement or reply to flag abuse, threats or non-consensual sharing.</p>
        </Section>

        <Section title="Contact">
          <p>Questions or deletion requests can be sent to the operator of this app (the person who set up and deployed it).</p>
        </Section>
      </article>
    </div>
  )
}
