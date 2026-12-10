import { Bell, LayoutDashboard, LogOut, Plus, ShieldCheck, UserRound } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationsContext'
import { Avatar } from './Avatar'
import { Wordmark } from './Brand'
import { cx } from './ui'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/cases/new', label: 'New case', icon: Plus },
  { to: '/notifications', label: 'Alerts', icon: Bell },
  { to: '/profile', label: 'Profile', icon: UserRound },
]

export function AppLayout() {
  const { profile, signOut } = useAuth()
  const { unread } = useNotifications()

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Wordmark to="/dashboard" />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} end={to !== '/dashboard'}
                className={({ isActive }) => cx('relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors',
                  isActive ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
                <Icon className="h-4 w-4" />
                {label}
                {to === '/notifications' && unread > 0 && (
                  <span className="ml-0.5 rounded-full bg-brass px-1.5 text-[11px] font-semibold text-white">{unread}</span>
                )}
              </NavLink>
            ))}
            <NavLink to="/privacy" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted hover:text-ink">
              <ShieldCheck className="h-4 w-4" /> Privacy
            </NavLink>
          </nav>
          <div className="flex items-center gap-2">
            <NavLink to="/notifications" className="relative rounded-full p-2 text-ink-soft md:hidden" aria-label={`Notifications (${unread} unread)`}>
              <Bell className="h-5 w-5" />
              {unread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-brass ring-2 ring-paper" />}
            </NavLink>
            <Avatar name={profile?.display_name} path={profile?.avatar_path} size={34} />
            <button
              onClick={async () => { await signOut(); window.location.replace('/login') }}
              className="hidden rounded-lg p-2 text-muted hover:bg-paper-deep hover:text-ink md:block" aria-label="Sign out" title="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 md:pb-16 md:pt-10">
        <Outlet />
      </main>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-md safe-bottom md:hidden" aria-label="Main">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to !== '/dashboard'}
              className={({ isActive }) => cx('relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium',
                isActive ? 'text-ink' : 'text-muted')}>
              {({ isActive }) => (
                <>
                  <span className={cx('flex h-8 w-12 items-center justify-center rounded-full transition-colors', isActive && 'bg-brass-soft text-brass-deep',
                    to === '/cases/new' && !isActive && 'bg-ink text-paper')}>
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  {label}
                  {to === '/notifications' && unread > 0 && (
                    <span className="absolute right-[26%] top-1.5 rounded-full bg-brass px-1.5 text-[10px] font-semibold text-white">{unread}</span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
