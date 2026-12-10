import type { SettlementOption, StatementKind } from './types'

export const CATEGORIES: { value: string; label: string; hint: string }[] = [
  { value: 'miscommunication', label: 'Miscommunication', hint: 'Something was said or heard differently' },
  { value: 'trust', label: 'Trust', hint: 'Something affected how safe or certain you feel' },
  { value: 'time_attention', label: 'Time and attention', hint: 'Feeling unseen, unheard or deprioritised' },
  { value: 'expectations', label: 'Expectations', hint: 'Different ideas of what should happen' },
  { value: 'emotional_hurt', label: 'Emotional hurt', hint: 'Words or actions that caused pain' },
  { value: 'arguments', label: 'Arguments', hint: 'A conflict that escalated' },
  { value: 'boundaries', label: 'Boundaries', hint: 'Limits that were unclear or crossed' },
  { value: 'apologies', label: 'Apologies', hint: 'An apology that is needed or did not land' },
  { value: 'other', label: 'Other', hint: 'Something else entirely' },
]

export function categoryLabel(value: string): string {
  return CATEGORIES.find((c) => c.value === value)?.label ?? 'Other'
}

export const KIND_LABEL: Record<StatementKind, string> = {
  initial: 'Initial statement',
  response: 'Partner response',
  rebuttal: 'Further statement',
  final: 'Final statement',
}

export const KIND_STAGE: Record<StatementKind, string> = {
  initial: 'Opening',
  response: 'Response',
  rebuttal: 'Discussion',
  final: 'Final statements',
}

export const RESPONSE_SECTIONS: { key: string; label: string; help: string }[] = [
  { key: 'perspective', label: 'My perspective', help: 'How you experienced what happened.' },
  { key: 'misunderstandings', label: 'Misunderstandings I want to clarify', help: 'Anything you believe was read differently from how you meant it.' },
  { key: 'hurt', label: 'What hurt me', help: 'It is okay to name it plainly and kindly.' },
  { key: 'wish_understood', label: 'What I wish you understood', help: 'The one or two things that matter most to you.' },
]

export const FINAL_SECTIONS: { key: string; label: string; help: string }[] = [
  { key: 'understand', label: 'What I want you to understand', help: 'The heart of what you want to be heard.' },
  { key: 'responsibility', label: 'What I accept responsibility for', help: 'Your own part — without self-blame.' },
  { key: 'change', label: 'What I believe needs to change', help: 'Patterns or situations, not the other person.' },
  { key: 'need', label: 'What I need going forward', help: 'Specific and reasonable needs.' },
  { key: 'willing', label: 'What I am willing to do differently', help: 'Commitments you can genuinely keep.' },
]

export const SETTLEMENT_OPTIONS: { value: SettlementOption; label: string; description: string }[] = [
  { value: 'reconciliation', label: 'Mutual Reconciliation', description: 'Both of us voluntarily agree to work on the relationship.' },
  { value: 'more_discussion', label: 'Need More Discussion', description: 'We are both willing to keep talking before deciding.' },
  { value: 'take_time', label: 'Take Some Time', description: 'One or both of us needs space for a while.' },
  { value: 'closure', label: 'Respectful Closure', description: 'We agree, with respect, not to continue the relationship.' },
  { value: 'not_ready', label: 'Not Ready to Decide', description: 'The decision stays open for now — and that is okay.' },
]

export function settlementLabel(value: string): string {
  return SETTLEMENT_OPTIONS.find((o) => o.value === value)?.label ?? value
}

export const REPLY_KINDS = [
  { value: 'reply', label: 'Reply' },
  { value: 'clarification', label: 'Clarification' },
  { value: 'question', label: 'Question' },
] as const

export const REPORT_REASONS = [
  { value: 'harassment', label: 'Harassment or insults' },
  { value: 'threats', label: 'Threats or intimidation' },
  { value: 'explicit', label: 'Explicit or sexual content' },
  { value: 'privacy', label: 'Shares private information without consent' },
  { value: 'self_harm', label: 'Someone may be at risk of harm' },
  { value: 'other', label: 'Something else' },
] as const

export const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024

export const EVIDENCE_TYPES: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'image/gif': ['gif'],
  'image/heic': ['heic'],
  'application/pdf': ['pdf'],
  'text/plain': ['txt'],
  'application/msword': ['doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
}

export const AVATAR_TYPES: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
}
