import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { NotificationRow } from '../lib/types'
import { useAuth } from './AuthContext'

interface NotifState {
  items: NotificationRow[]
  unread: number
  refresh: () => Promise<void>
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
}

const Ctx = createContext<NotifState | null>(null)

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [items, setItems] = useState<NotificationRow[]>([])

  const refresh = useCallback(async () => {
    if (!user) { setItems([]); return }
    const { data } = await supabase
      .from('notifications')
      .select('id, case_id, type, title, body, link, read_at, created_at')
      .order('created_at', { ascending: false })
      .limit(60)
    setItems((data as NotificationRow[]) ?? [])
  }, [user])

  useEffect(() => {
    refresh()
    if (!user) return
    const t = window.setInterval(refresh, 30_000)
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => { window.clearInterval(t); window.removeEventListener('focus', onFocus) }
  }, [user, refresh])

  const markRead = async (id: string) => {
    setItems((xs) => xs.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)))
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)
  }
  const markAllRead = async () => {
    const now = new Date().toISOString()
    setItems((xs) => xs.map((n) => ({ ...n, read_at: n.read_at ?? now })))
    await supabase.from('notifications').update({ read_at: now }).is('read_at', null)
  }

  return (
    <Ctx.Provider value={{ items, unread: items.filter((n) => !n.read_at).length, refresh, markRead, markAllRead }}>
      {children}
    </Ctx.Provider>
  )
}

export function useNotifications(): NotifState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useNotifications must be used inside NotificationsProvider')
  return v
}
