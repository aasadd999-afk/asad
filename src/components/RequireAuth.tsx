import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Spinner } from './ui'

export function RequireAuth() {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <Spinner />
  if (!user) {
    const next = encodeURIComponent(loc.pathname + loc.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  return <Outlet />
}

/** Only allows same-site relative redirect targets (prevents open redirects). */
export function safeNext(raw: string | null, fallback = '/dashboard'): string {
  if (!raw) return fallback
  try {
    const v = decodeURIComponent(raw)
    if (v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\')) return v
  } catch { /* ignore */ }
  return fallback
}
