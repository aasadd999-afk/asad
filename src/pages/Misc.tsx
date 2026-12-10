import { Compass, Settings } from 'lucide-react'
import { Wordmark } from '../components/Brand'
import { ButtonLink, Card } from '../components/ui'

export function NotConfigured() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4">
      <Wordmark />
      <Card className="mt-8 max-w-lg p-8">
        <Settings className="h-8 w-8 text-brass" />
        <h1 className="mt-4 text-2xl">Almost ready — connection settings needed</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          This copy of Relationship Court has not been connected to its Supabase database yet. Add the two environment variables
          <code className="mx-1 rounded bg-paper-deep px-1.5 py-0.5 text-xs">VITE_SUPABASE_URL</code> and
          <code className="mx-1 rounded bg-paper-deep px-1.5 py-0.5 text-xs">VITE_SUPABASE_ANON_KEY</code>
          (see <strong>DEPLOYMENT.md</strong>), then redeploy.
        </p>
      </Card>
    </div>
  )
}

export function NotFound() {
  return (
    <div className="flex flex-col items-center py-24 text-center">
      <Compass className="h-10 w-10 text-brass" />
      <h1 className="mt-4 text-3xl">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">This page does not exist, or you do not have access to it.</p>
      <ButtonLink to="/" variant="secondary" className="mt-6">Go home</ButtonLink>
    </div>
  )
}
