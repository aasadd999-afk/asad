export type Role = 'creator' | 'partner'
export type StatementKind = 'initial' | 'response' | 'rebuttal' | 'final'
export type SettlementOption = 'reconciliation' | 'more_discussion' | 'take_time' | 'closure' | 'not_ready'

export interface Profile {
  id: string
  display_name: string
  avatar_path: string | null
}

export interface CaseRow {
  id: string
  title: string
  description: string
  category: string
  incident_period: string
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface Participant {
  user_id: string
  role: Role
  joined_at: string
  left_at: string | null
  ready_for_finals: boolean
  profiles: Profile | null
}

export interface Statement {
  id: string
  case_id?: string
  author_id: string
  kind: StatementKind
  body?: string
  sections?: Record<string, string>
  status: 'draft' | 'submitted'
  submitted_at: string | null
  created_at: string
  updated_at?: string
}

export interface Reply {
  id: string
  case_id?: string
  statement_id?: string
  parent_reply_id?: string | null
  author_id: string
  kind?: 'reply' | 'clarification' | 'question'
  body?: string
  created_at: string
}

export interface Invitation {
  id: string
  status: 'pending' | 'accepted' | 'declined' | 'revoked'
  invitee_email?: string | null
  expires_at: string
  created_at: string
}

export interface SettlementResponse {
  id?: string
  responder_id: string
  decision: 'accept' | 'decline'
  note?: string
  created_at?: string
}

export interface Proposal {
  id: string
  option: SettlementOption
  conditions?: string
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn'
  proposed_by: string | null
  created_at: string
  resolved_at: string | null
  settlement_responses: SettlementResponse[]
}

export interface Evidence {
  id: string
  case_id: string
  uploaded_by: string
  statement_id: string | null
  kind: 'file' | 'note'
  title: string
  note: string
  storage_path: string | null
  file_name: string | null
  mime_type: string | null
  size_bytes: number | null
  created_at: string
}

export interface Activity {
  id: string
  case_id: string
  actor_id: string | null
  event_type: string
  summary: string
  created_at: string
}

export interface NotificationRow {
  id: string
  case_id: string | null
  type: string
  title: string
  body: string
  link: string | null
  read_at: string | null
  created_at: string
}

/** Everything about one case that the current user is allowed to see. */
export interface CaseBundle {
  case: CaseRow
  participants: Participant[]
  statements: Statement[]
  replies: Reply[]
  invitations: Invitation[]
  proposals: Proposal[]
  evidence?: Evidence[]
  activity?: Activity[]
}
