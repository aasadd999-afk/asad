import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Wordmark } from '../components/Brand'

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6"><Wordmark /></header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:items-center sm:pt-0">
        <div className="w-full max-w-md animate-rise">
          <div className="rounded-3xl border border-line bg-surface p-6 shadow-xl shadow-ink/5 sm:p-8">
            <h1 className="text-[1.85rem] leading-tight">{title}</h1>
            {subtitle && <p className="mt-2 text-sm leading-relaxed text-muted">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-5 text-center text-sm text-muted">{footer}</div>}
          <p className="mt-6 text-center text-xs text-muted"><Link to="/privacy" className="underline-offset-2 hover:underline">Privacy & safety</Link></p>
        </div>
      </main>
    </div>
  )
}
