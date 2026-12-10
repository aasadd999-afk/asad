import { describe, expect, it } from 'vitest'
import { deriveCaseState, stageAt } from './caseState'
import type { CaseBundle, Participant } from './types'

const A = 'user-a'
const B = 'user-b'
const T = (m: number) => new Date(Date.UTC(2026, 11, 1, 10, m)).toISOString()
const now = new Date(Date.UTC(2026, 11, 2))

function part(user_id: string, role: 'creator' | 'partner', extra: Partial<Participant> = {}): Participant {
  return { user_id, role, joined_at: T(role === 'creator' ? 0 : 3), left_at: null, ready_for_finals: false,
    profiles: { id: user_id, display_name: role === 'creator' ? 'Arman' : 'Aleyha', avatar_path: null }, ...extra }
}

function base(): CaseBundle {
  return {
    case: { id: 'c1', title: 'Case', description: '', category: 'trust', incident_period: '', created_by: A, created_at: T(0), updated_at: T(0) },
    participants: [part(A, 'creator')],
    statements: [{ id: 's1', author_id: A, kind: 'initial', status: 'draft', submitted_at: null, created_at: T(0) }],
    replies: [], invitations: [], proposals: [],
  }
}

const statusOf = (b: CaseBundle, me: string, key: string) =>
  deriveCaseState(b, me, now).timeline.find((s) => s.key === key)?.status

describe('deriveCaseState', () => {
  it('starts as a draft waiting on the creator', () => {
    const s = deriveCaseState(base(), A, now)
    expect(s.stage).toBe('draft')
    expect(s.waitingOn).toBe('me')
    expect(s.timeline).toHaveLength(11)
    expect(s.timeline[0].status).toBe('done')
    expect(s.timeline[1].status).toBe('current')
  })

  it('moves through invite → awaiting acceptance → awaiting response', () => {
    const b = base()
    b.statements[0] = { ...b.statements[0], status: 'submitted', submitted_at: T(1) }
    expect(deriveCaseState(b, A, now).stage).toBe('invite')
    b.invitations = [{ id: 'i1', status: 'pending', created_at: T(2), expires_at: T(2000) }]
    const s = deriveCaseState(b, A, now)
    expect(s.stage).toBe('awaiting_acceptance')
    expect(s.waitingOn).toBe('partner')
    expect(s.pendingInvitation?.id).toBe('i1')

    b.invitations[0].status = 'accepted'
    b.participants.push(part(B, 'partner'))
    expect(deriveCaseState(b, A, now)).toMatchObject({ stage: 'awaiting_response', waitingOn: 'partner' })
    expect(deriveCaseState(b, B, now)).toMatchObject({ stage: 'awaiting_response', waitingOn: 'me' })
  })

  it('treats an expired invitation as needing a new invite', () => {
    const b = base()
    b.statements[0] = { ...b.statements[0], status: 'submitted', submitted_at: T(1) }
    b.invitations = [{ id: 'i1', status: 'pending', created_at: T(2), expires_at: T(5) }]
    expect(deriveCaseState(b, A, now).stage).toBe('invite')
  })

  function discussion(): CaseBundle {
    const b = base()
    b.statements[0] = { ...b.statements[0], status: 'submitted', submitted_at: T(1) }
    b.invitations = [{ id: 'i1', status: 'accepted', created_at: T(2), expires_at: T(2000) }]
    b.participants.push(part(B, 'partner'))
    b.statements.push({ id: 's2', author_id: B, kind: 'response', status: 'submitted', submitted_at: T(4), created_at: T(4) })
    return b
  }

  it('discussion: each person is asked until they are ready; rebuttal step can be skipped', () => {
    const b = discussion()
    expect(deriveCaseState(b, A, now)).toMatchObject({ stage: 'discussion', waitingOn: 'me' })
    b.participants[0].ready_for_finals = true
    expect(deriveCaseState(b, A, now).waitingOn).toBe('partner')
    expect(deriveCaseState(b, B, now).waitingOn).toBe('me')
    b.participants[1].ready_for_finals = true
    const s = deriveCaseState(b, A, now)
    expect(s.stage).toBe('final_statements')
    expect(statusOf(b, A, 'rebuttal')).toBe('skipped')
    expect(statusOf(b, A, 'discussion_done')).toBe('done')
  })

  it('records rebuttals and replies on the timeline', () => {
    const b = discussion()
    b.replies = [{ id: 'r1', author_id: A, created_at: T(6) }]
    expect(statusOf(b, A, 'rebuttal')).toBe('done')
  })

  it('final statements, then review, then settlement pending/accepted', () => {
    const b = discussion()
    b.participants.forEach((p) => (p.ready_for_finals = true))
    b.statements.push({ id: 'f1', author_id: A, kind: 'final', status: 'submitted', submitted_at: T(8), created_at: T(8) })
    expect(deriveCaseState(b, A, now)).toMatchObject({ stage: 'final_statements', waitingOn: 'partner' })
    b.statements.push({ id: 'f2', author_id: B, kind: 'final', status: 'submitted', submitted_at: T(9), created_at: T(9) })
    expect(deriveCaseState(b, A, now)).toMatchObject({ stage: 'final_review', waitingOn: 'both' })
    expect(statusOf(b, A, 'review')).toBe('current')

    b.proposals = [{ id: 'p1', option: 'reconciliation', status: 'pending', proposed_by: A, created_at: T(10), resolved_at: null, settlement_responses: [] }]
    expect(deriveCaseState(b, A, now)).toMatchObject({ stage: 'settlement_pending', waitingOn: 'partner' })
    expect(deriveCaseState(b, B, now)).toMatchObject({ stage: 'settlement_pending', waitingOn: 'me' })
    expect(statusOf(b, A, 'outcome')).toBe('current')

    b.proposals[0].status = 'declined'
    const declined = deriveCaseState(b, A, now)
    expect(declined.stage).toBe('final_review')
    expect(declined.resolved).toBe(false)
    expect(declined.timeline.at(-1)).toMatchObject({ label: 'Settlement Declined', tone: 'negative' })

    b.proposals.push({ id: 'p2', option: 'reconciliation', status: 'accepted', proposed_by: B, created_at: T(11), resolved_at: T(12), settlement_responses: [] })
    const done = deriveCaseState(b, A, now)
    expect(done).toMatchObject({ stage: 'settled', resolved: true, completed: true, outcome: 'Mutual Reconciliation' })
    expect(done.timeline.every((s) => s.status === 'done' || s.status === 'skipped')).toBe(true)
  })

  it('an accepted "take some time" does not close the case', () => {
    const b = discussion()
    b.participants.forEach((p) => (p.ready_for_finals = true))
    b.statements.push({ id: 'f1', author_id: A, kind: 'final', status: 'submitted', submitted_at: T(8), created_at: T(8) })
    b.statements.push({ id: 'f2', author_id: B, kind: 'final', status: 'submitted', submitted_at: T(9), created_at: T(9) })
    b.proposals = [{ id: 'p1', option: 'take_time', status: 'accepted', proposed_by: A, created_at: T(10), resolved_at: T(11), settlement_responses: [] }]
    const s = deriveCaseState(b, A, now)
    expect(s.resolved).toBe(false)
    expect(s.stage).toBe('final_review')
    expect(s.nextAction).toMatch(/Take Some Time/)
  })

  it('marks the case completed when the partner leaves', () => {
    const b = discussion()
    b.participants[1].left_at = T(20)
    expect(deriveCaseState(b, A, now)).toMatchObject({ stage: 'partner_left', completed: true, waitingOn: 'none' })
  })
})

describe('stageAt', () => {
  it('names the stage at a moment in time', () => {
    const b = base()
    b.statements[0] = { ...b.statements[0], status: 'submitted', submitted_at: T(1) }
    b.participants.push(part(B, 'partner'))
    b.statements.push({ id: 's2', author_id: B, kind: 'response', status: 'submitted', submitted_at: T(4), created_at: T(4) })
    const tl = deriveCaseState(b, A, now).timeline
    expect(stageAt(tl, T(2))).toBe('Opening')
    expect(stageAt(tl, T(5))).toBe('Discussion')
  })
})
