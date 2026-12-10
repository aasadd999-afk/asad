import { Bell, CheckCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, EmptyState, PageHeader } from '../components/ui'
import { useNotifications } from '../context/NotificationsContext'
import { formatDateTime } from '../lib/format'

export default function Notifications() {
  const { items, unread, markRead, markAllRead } = useNotifications()
  const navigate = useNavigate()
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Notifications" title="Updates"
        actions={unread > 0 && <Button variant="secondary" size="sm" icon={<CheckCheck className="h-4 w-4" />} onClick={markAllRead}>Mark all read</Button>}>
        {unread > 0 ? `${unread} unread` : 'You are all caught up.'}
      </PageHeader>
      {items.length === 0 ? (
        <EmptyState icon={<Bell className="h-8 w-8" />} title="No notifications yet">You will be notified here when something happens in one of your cases.</EmptyState>
      ) : (
        <Card className="divide-y divide-line overflow-hidden">
          {items.map((n) => (
            <button key={n.id} onClick={async () => { await markRead(n.id); if (n.link) navigate(n.link) }}
              className="flex w-full gap-4 px-5 py-4 text-left transition-colors hover:bg-paper/70">
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.read_at ? 'bg-line' : 'bg-brass'}`} aria-label={n.read_at ? 'Read' : 'Unread'} />
              <span className="min-w-0 flex-1">
                <span className={`block ${n.read_at ? 'text-ink-soft' : 'font-medium text-ink'}`}>{n.title}</span>
                {n.body && <span className="mt-0.5 block text-sm text-muted">{n.body}</span>}
                <span className="mt-1 block text-xs text-muted">{formatDateTime(n.created_at)}</span>
              </span>
            </button>
          ))}
        </Card>
      )}
    </div>
  )
}
