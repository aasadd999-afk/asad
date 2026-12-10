import { supabase } from './supabase'
import type { Activity, CaseBundle, CaseRow, Evidence, Invitation, Participant, Proposal, Reply, Statement } from './types'

const PARTICIPANT_COLS = 'user_id, role, joined_at, left_at, ready_for_finals, profiles(id, display_name, avatar_path)'
const INVITATION_COLS = 'id, status, invitee_email, expires_at, created_at'
const PROPOSAL_COLS =
  'id, option, conditions, status, proposed_by, created_at, resolved_at, settlement_responses(id, responder_id, decision, note, created_at)'

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw res.error
  return res.data as T
}

/** Loads everything about one case that the signed-in user is allowed to see. */
export async function loadCaseBundle(caseId: string): Promise<CaseBundle | null> {
  const [c, parts, stmts, reps, invs, props, ev, act] = await Promise.all([
    supabase.from('cases').select('id, title, description, category, incident_period, created_by, created_at, updated_at').eq('id', caseId).maybeSingle(),
    supabase.from('case_participants').select(PARTICIPANT_COLS).eq('case_id', caseId),
    supabase.from('statements').select('*').eq('case_id', caseId).order('created_at'),
    supabase.from('replies').select('*').eq('case_id', caseId).order('created_at'),
    supabase.from('invitations').select(INVITATION_COLS).eq('case_id', caseId).order('created_at'),
    supabase.from('settlement_proposals').select(PROPOSAL_COLS).eq('case_id', caseId).order('created_at'),
    supabase.from('evidence').select('*').eq('case_id', caseId).order('created_at'),
    supabase.from('case_activity').select('*').eq('case_id', caseId).order('created_at'),
  ])
  const caseRow = must(c) as CaseRow | null
  if (!caseRow) return null
  return {
    case: caseRow,
    participants: must(parts) as unknown as Participant[],
    statements: must(stmts) as Statement[],
    replies: must(reps) as Reply[],
    invitations: must(invs) as Invitation[],
    proposals: must(props) as unknown as Proposal[],
    evidence: must(ev) as Evidence[],
    activity: must(act) as Activity[],
  }
}

/** Light-weight bundles (no statement text) for every case on the dashboard. */
export async function loadCaseSummaries(): Promise<CaseBundle[]> {
  const res = await supabase
    .from('cases')
    .select(
      `id, title, description, category, incident_period, created_by, created_at, updated_at,
       case_participants(${PARTICIPANT_COLS}),
       statements(id, author_id, kind, status, submitted_at, created_at),
       replies(id, author_id, created_at),
       invitations(${INVITATION_COLS}),
       settlement_proposals(${PROPOSAL_COLS})`,
    )
    .order('updated_at', { ascending: false })
  const rows = must(res) as unknown as Array<
    CaseRow & {
      case_participants: Participant[]
      statements: Statement[]
      replies: Reply[]
      invitations: Invitation[]
      settlement_proposals: Proposal[]
    }
  >
  return rows.map((r) => ({
    case: {
      id: r.id, title: r.title, description: r.description, category: r.category,
      incident_period: r.incident_period, created_by: r.created_by, created_at: r.created_at, updated_at: r.updated_at,
    },
    participants: r.case_participants,
    statements: r.statements,
    replies: r.replies,
    invitations: r.invitations,
    proposals: r.settlement_proposals,
  }))
}

export interface PendingInvitation {
  invitation_id: string
  inviter_name: string
  case_title: string
  created_at: string
  expires_at: string
}

export async function loadPendingInvitations(): Promise<PendingInvitation[]> {
  return must(await supabase.rpc('my_pending_invitations')) as PendingInvitation[]
}

export async function loadRecentActivity(limit = 8): Promise<(Activity & { cases: { title: string } | null })[]> {
  return must(
    await supabase
      .from('case_activity')
      .select('id, case_id, actor_id, event_type, summary, created_at, cases(title)')
      .order('created_at', { ascending: false })
      .limit(limit),
  ) as unknown as (Activity & { cases: { title: string } | null })[]
}

// ---------------------------------------------------------------- signed URLs (private storage)
const urlCache = new Map<string, { url: string; exp: number }>()

export async function signedUrl(bucket: 'evidence' | 'avatars', path: string, seconds = 600): Promise<string | null> {
  const key = `${bucket}/${path}`
  const hit = urlCache.get(key)
  if (hit && hit.exp > Date.now() + 30_000) return hit.url
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, seconds)
  if (error || !data) return null
  urlCache.set(key, { url: data.signedUrl, exp: Date.now() + seconds * 1000 })
  return data.signedUrl
}

/** Removes this user's own uploaded files (used before leaving a case / deleting an account). */
export async function removeMyEvidenceFiles(userId: string, caseId?: string): Promise<void> {
  let q = supabase.from('evidence').select('storage_path').eq('uploaded_by', userId).not('storage_path', 'is', null)
  if (caseId) q = q.eq('case_id', caseId)
  const { data } = await q
  const paths = (data ?? []).map((r: { storage_path: string | null }) => r.storage_path!).filter(Boolean)
  for (let i = 0; i < paths.length; i += 100) {
    await supabase.storage.from('evidence').remove(paths.slice(i, i + 100))
  }
}
