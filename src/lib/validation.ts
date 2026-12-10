import { AVATAR_MAX_BYTES, AVATAR_TYPES, EVIDENCE_MAX_BYTES, EVIDENCE_TYPES } from './constants'

export const BLOCKED_EXTENSIONS = [
  'exe', 'bat', 'cmd', 'com', 'msi', 'sh', 'bash', 'ps1', 'apk', 'app', 'dmg', 'jar', 'js',
  'vbs', 'scr', 'dll', 'bin', 'run', 'html', 'htm', 'svg',
]

export function fileExtension(name: string): string {
  const i = name.lastIndexOf('.')
  return i >= 0 ? name.slice(i + 1).toLowerCase() : ''
}

export interface FileCheck {
  ok: boolean
  error?: string
  mime?: string
  ext?: string
}

function checkFile(
  file: { name: string; size: number; type: string },
  types: Record<string, string[]>,
  maxBytes: number,
): FileCheck {
  const ext = fileExtension(file.name)
  if (!ext || BLOCKED_EXTENSIONS.includes(ext)) {
    return { ok: false, error: 'This type of file is not allowed.' }
  }
  // Some phones report an empty MIME type; fall back to the extension.
  const mime = file.type || Object.keys(types).find((m) => types[m].includes(ext)) || ''
  const allowedExts = types[mime]
  if (!allowedExts || !allowedExts.includes(ext)) {
    const list = [...new Set(Object.values(types).flat())].join(', ')
    return { ok: false, error: `Allowed file types: ${list}.` }
  }
  if (file.size <= 0) return { ok: false, error: 'This file is empty.' }
  if (file.size > maxBytes) {
    return { ok: false, error: `Files must be ${Math.round(maxBytes / 1024 / 1024)} MB or smaller.` }
  }
  return { ok: true, mime, ext }
}

export const checkEvidenceFile = (f: { name: string; size: number; type: string }) =>
  checkFile(f, EVIDENCE_TYPES, EVIDENCE_MAX_BYTES)
export const checkAvatarFile = (f: { name: string; size: number; type: string }) =>
  checkFile(f, AVATAR_TYPES, AVATAR_MAX_BYTES)

export function isValidEmail(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())
}

export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return 'Use at least 8 characters.'
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use a mix of letters and numbers.'
  return null
}

/** Normalises what someone types or pastes as an invitation code (or a full invite link). */
export function normalizeInviteCode(input: string): string {
  const fromLink = input.match(/\/invite\/([^/?#\s]+)/)
  const raw = (fromLink ? fromLink[1] : input).toUpperCase().replace(/[^0-9A-Z]/g, '')
  return raw.replace(/O/g, '0').replace(/[IL]/g, '1')
}

export function formatInviteCode(normalized: string): string {
  return normalized.replace(/(.{4})(?=.)/g, '$1-')
}

export function safeFileName(name: string): string {
  const cleaned = name.replace(/[^\p{L}\p{N}._ -]/gu, '').trim()
  return (cleaned || 'file').slice(0, 120)
}
