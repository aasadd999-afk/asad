import { settlementLabel } from './constants'
import type { CaseBundle, Participant, Proposal, Statement } from './types'

export type StepStatus = 'done' | 'current' | 'pending' | 'skipped'

export interface TimelineStep {
  key: string
  label: string
  status: StepStatus
  at?: string | null
  detail?: string
  tone?: 'positive' | 'negative' | 'neutral'
}

export type StageKey =
  | 'draft'
  | 'invite'
  | 'awaiting_acceptance'
  | 'awaiting_response'
  | 'discussion'
  | 'final_statements'
  | 'final_review'
  | 'settlement_pending'
  | 'settled'
  | 'partner_left'

export type Waiting = 'me' | 'partner' | 'both' | 'none'

export interface CaseState {
  me: Participant | undefined
  partner: Participant | undefined
  myRole: 'creator' | 'partner' | undefined
  stage: StageKey
  stageLabel: string
  waitingOn: Waiting
  nextAction: string
  nextHref: string
  resolved: boolean
  completed: boolean
  outcome?: string
  timeline: TimelineStep[]
  initial?: Statement
  response?: Statement
  latestProposal?: Proposal
  pendingInvitation?: CaseBundle['invitations'][number]
}

const RESOLVING = ['reconciliation', 'closure']

const byDate = <T>(get: (x: T) => string | null | undefined) => (a: T, b: T) =>
  new Date(get(a) ?? 0).getTime() - new Date(get(b) ?? 0).getTime()

export const STAGE_LABELS: Record<StageKey, string> = {
  draft: 'Drafting statement',
  invite: 'Ready to invite',
  awaiting_acceptance: 'Invitation sent',
  awaiting_response: 'Awaiting response',
  discussion: 'Discussion',
  final_statements: 'Final statements',
  final_review: 'Final review',
  settlement_pending: 'Settlement proposed',
  settled: 'Settled',
  partner_left: 'Closed — participant left',
}

export function deriveCaseState(b: CaseBundle, myId: string, now: Date = new Date()): CaseState {
  const id = b.case.id
  const href = (p = '') => `/cases/${id}${p}`
  const me = b.participants.find((p) => p.user_id === myId)
  const partnerP = b.participants.find((p) => p.user_id !== myId)
  const invited = b.participants.find((p) => p.role === 'partner')
  const myRole = me?.role

  const submitted = b.statements.filter((s) => s.status === 'submitted')
  const initial = b.statements.find((s) => s.kind === 'initial' && (s.status === 'submitted' || s.author_id === myId))
  const initialSubmitted = initial?.status === 'submitted'
  const response = submitted.find((s) => s.kind === 'response')
  const rebuttals = submitted.filter((s) => s.kind === 'rebuttal').sort(byDate((s) => s.submitted_at))
  const replies = [...b.replies].sort(byDate((r) => r.created_at))
  const myFinal = submitted.find((s) => s.kind === 'final' && s.author_id === myId)
  const finalsSubmitted = submitted.filter((s) => s.kind === 'final')
  const active = b.participants.filter((p) => !p.left_at)
  const bothReady = active.length === 2 && active.every((p) => p.ready_for_finals)
  // A partner's final is only visible once mine is submitted, so "both" is known when I see two.
  const bothFinals = new Set(finalsSubmitted.map((s) => s.author_id)).size >= 2
  const finalsStarted = finalsSubmitted.length > 0

  const invitations = [...b.invitations].sort(byDate((i) => i.created_at))
  const firstInvite = invitations[0]
  const pendingInvitation = invitations.find(
    (i) => i.status === 'pending' && new Date(i.expires_at).getTime() > now.getTime(),
  )
  const proposals = [...b.proposals].sort(byDate((p) => p.created_at))
  const latestProposal = proposals[proposals.length - 1]
  const resolvingProposal = proposals.find((p) => p.status === 'accepted' && RESOLVING.includes(p.option))
  const resolved = !!resolvingProposal
  const activity = b.activity ?? []
  const discussionCompletedAt =
    activity.find((a) => a.event_type === 'discussion_completed')?.created_at ?? null

  const firstDiscussionAt = [rebuttals[0]?.submitted_at, replies[0]?.created_at]
    .filter(Boolean)
    .sort()[0] as string | undefined

  // ------------------------------------------------------------------ timeline
  const steps: TimelineStep[] = [
    { key: 'created', label: 'Case Created', status: 'done', at: b.case.created_at },
    {
      key: 'initial', label: 'Initial Statement Submitted',
      status: initialSubmitted ? 'done' : 'pending', at: initialSubmitted ? initial?.submitted_at : null,
    },
    {
      key: 'invited', label: 'Invitation Sent',
      status: firstInvite || invited ? 'done' : 'pending', at: firstInvite?.created_at ?? null,
    },
    {
      key: 'accepted', label: 'Invitation Accepted',
      status: invited ? 'done' : 'pending', at: invited?.joined_at ?? null,
    },
    {
      key: 'response', label: 'Partner Response Submitted',
      status: response ? 'done' : 'pending', at: response?.submitted_at ?? null,
    },
    {
      key: 'rebuttal', label: 'Rebuttal Submitted',
      status: firstDiscussionAt ? 'done' : 'pending', at: firstDiscussionAt ?? null,
      detail: firstDiscussionAt ? `${rebuttals.length} further statement(s), ${replies.length} repl${replies.length === 1 ? 'y' : 'ies'}` : undefined,
    },
    {
      key: 'discussion_done', label: 'Discussion Completed',
      status: bothReady || finalsStarted ? 'done' : 'pending', at: discussionCompletedAt,
      detail: !bothReady && active.some((p) => p.ready_for_finals) ? 'One of you is ready to move on' : undefined,
    },
    {
      key: 'finals', label: 'Final Statements Submitted',
      status: bothFinals ? 'done' : 'pending',
      at: bothFinals ? finalsSubmitted.map((s) => s.submitted_at ?? '').sort().at(-1) : null,
      detail: !bothFinals && myFinal ? 'Yours is submitted' : undefined,
    },
    {
      key: 'review', label: 'Final Review',
      status: bothFinals && proposals.length > 0 ? 'done' : 'pending',
      at: bothFinals && proposals.length > 0 ? proposals[0].created_at : null,
    },
    {
      key: 'proposed', label: 'Settlement Proposed',
      status: proposals.length > 0 ? 'done' : 'pending', at: proposals[0]?.created_at ?? null,
      detail: latestProposal ? settlementLabel(latestProposal.option) : undefined,
    },
  ]

  let outcomeStep: TimelineStep = { key: 'outcome', label: 'Settlement Accepted / Declined / Pending', status: 'pending' }
  if (latestProposal) {
    const label = settlementLabel(latestProposal.option)
    if (latestProposal.status === 'accepted') {
      outcomeStep = { key: 'outcome', label: 'Settlement Accepted', status: 'done', at: latestProposal.resolved_at, detail: `Mutually accepted: ${label}`, tone: 'positive' }
    } else if (latestProposal.status === 'declined') {
      outcomeStep = { key: 'outcome', label: 'Settlement Declined', status: 'pending', at: latestProposal.resolved_at, detail: `${label} was declined — you can talk more or propose again`, tone: 'negative' }
    } else if (latestProposal.status === 'withdrawn') {
      outcomeStep = { key: 'outcome', label: 'Settlement Pending', status: 'pending', at: latestProposal.resolved_at, detail: 'The last proposal was withdrawn' }
    } else {
      outcomeStep = { key: 'outcome', label: 'Settlement Pending', status: 'pending', detail: `${label} is awaiting a response`, tone: 'neutral' }
    }
  }
  steps.push(outcomeStep)

  // later steps being done means earlier optional ones were skipped; first open step is current
  let lastDone = -1
  steps.forEach((s, i) => { if (s.status === 'done') lastDone = i })
  steps.forEach((s, i) => { if (s.status !== 'done' && i < lastDone) s.status = 'skipped' })
  const firstOpen = steps.findIndex((s) => s.status === 'pending')
  if (firstOpen >= 0) steps[firstOpen].status = 'current'

  // ------------------------------------------------------------------ stage + whose turn
  let stage: StageKey
  let waitingOn: Waiting = 'none'
  let nextAction = ''
  let nextHref = href()
  let outcome: string | undefined
  const partnerName = partnerP?.profiles?.display_name ?? 'your partner'
  const partnerLeft = !!(partnerP && partnerP.left_at)

  if (resolved) {
    stage = 'settled'
    outcome = settlementLabel(resolvingProposal!.option)
    nextAction = `Both of you accepted: ${outcome}.`
    nextHref = href('/settlement')
  } else if (partnerLeft) {
    stage = 'partner_left'
    nextAction = `${partnerName} has left this case. You can keep reading it, or leave too to delete it.`
  } else if (!initialSubmitted) {
    stage = 'draft'
    waitingOn = myRole === 'creator' ? 'me' : 'partner'
    nextAction = myRole === 'creator' ? 'Finish and submit your initial statement.' : 'Waiting for the initial statement.'
  } else if (!invited) {
    if (pendingInvitation) {
      stage = 'awaiting_acceptance'
      waitingOn = 'partner'
      nextAction = 'Your invitation has been created. Waiting for your partner to accept.'
    } else {
      stage = 'invite'
      waitingOn = 'me'
      nextAction = 'Invite your partner to join the case.'
    }
  } else if (!response) {
    stage = 'awaiting_response'
    waitingOn = myRole === 'partner' ? 'me' : 'partner'
    nextAction = myRole === 'partner'
      ? 'Read the statement and write your response — in your own time.'
      : `Waiting for ${partnerName} to respond. There is no rush.`
    nextHref = href('/discussion')
  } else if (!bothReady && !finalsStarted) {
    stage = 'discussion'
    if (!me?.ready_for_finals) {
      waitingOn = 'me'
      nextAction = 'Continue the discussion, or mark that you are ready for final statements.'
    } else {
      waitingOn = 'partner'
      nextAction = `You are ready for final statements. ${partnerName} may still want to talk.`
    }
    nextHref = href('/discussion')
  } else if (!bothFinals) {
    stage = 'final_statements'
    waitingOn = myFinal ? 'partner' : 'me'
    nextAction = myFinal
      ? `Your final statement is in. Waiting for ${partnerName}'s.`
      : 'Write your final statement. Your partner will not see it until you submit.'
    nextHref = href('/final')
  } else if (latestProposal?.status === 'pending') {
    stage = 'settlement_pending'
    const mine = latestProposal.proposed_by === myId
    waitingOn = mine ? 'partner' : 'me'
    nextAction = mine
      ? `Your proposal (${settlementLabel(latestProposal.option)}) is waiting for ${partnerName}.`
      : `${partnerName} proposed: ${settlementLabel(latestProposal.option)}. Respond when you are ready.`
    nextHref = href('/settlement')
  } else {
    stage = 'final_review'
    waitingOn = 'both'
    const accepted = latestProposal?.status === 'accepted' ? settlementLabel(latestProposal.option) : null
    nextAction = accepted
      ? `You agreed: ${accepted}. When you are ready, either of you can propose a next step.`
      : 'Review the final hearing together, then either of you can propose a settlement.'
    nextHref = href(latestProposal ? '/settlement' : '/hearing')
  }

  return {
    me, partner: partnerP, myRole, stage, stageLabel: STAGE_LABELS[stage], waitingOn,
    nextAction, nextHref, resolved, completed: resolved || partnerLeft, outcome,
    timeline: steps, initial, response, latestProposal, pendingInvitation,
  }
}

/** The stage name in effect at a given moment — shown on each reply. */
export function stageAt(timeline: TimelineStep[], at: string): string {
  const t = new Date(at).getTime()
  const reached = timeline.filter((s) => s.status === 'done' && s.at && new Date(s.at).getTime() <= t)
  const last = reached[reached.length - 1]
  if (!last) return 'Opening'
  switch (last.key) {
    case 'created':
    case 'initial':
    case 'invited':
    case 'accepted':
      return 'Opening'
    case 'response':
    case 'rebuttal':
      return 'Discussion'
    case 'discussion_done':
      return 'Final statements'
    case 'finals':
    case 'review':
      return 'Final review'
    default:
      return 'Settlement'
  }
}
