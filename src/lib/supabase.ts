import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** True when the app has been given its Supabase connection settings. */
export const isConfigured = Boolean(url && anonKey && !url.includes('YOUR-PROJECT'))

export const supabase: SupabaseClient = createClient(
  url || 'https://not-configured.supabase.co',
  anonKey || 'not-configured',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
)

/** Turns any thrown/returned error into a short, safe, human message. */
export function friendlyError(err: unknown): string {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : ''
  if (!raw) return 'Something went wrong. Please try again.'
  if (/Failed to fetch|NetworkError|network/i.test(raw)) return 'You appear to be offline. Check your connection and try again.'
  if (/Invalid login credentials/i.test(raw)) return 'That email and password combination was not recognised.'
  if (/Email not confirmed/i.test(raw)) return 'Please confirm your email address first — check your inbox for the confirmation link.'
  if (/User already registered/i.test(raw)) return 'An account with this email already exists. Try signing in instead.'
  if (/row-level security|permission denied/i.test(raw)) return 'You do not have access to do that.'
  if (/JWT|session/i.test(raw) && /expired|invalid/i.test(raw)) return 'Your session has expired. Please sign in again.'
  if (/duplicate key/i.test(raw)) return 'This has already been submitted.'
  if (/check constraint/i.test(raw)) return 'Some of the information entered is not valid. Please review and try again.'
  if (/rate limit/i.test(raw)) return 'Too many attempts. Please wait a minute and try again.'
  // Messages raised deliberately by our database functions are written for people — show them.
  if (raw.length < 220) return raw
  return 'Something went wrong. Please try again.'
}
