import { describe, expect, it } from 'vitest'
import {
  checkAvatarFile, checkEvidenceFile, formatInviteCode, isValidEmail, normalizeInviteCode,
  passwordProblem, safeFileName,
} from './validation'

describe('evidence file validation', () => {
  it('accepts allowed types within the size limit', () => {
    expect(checkEvidenceFile({ name: 'chat.png', size: 2000, type: 'image/png' }).ok).toBe(true)
    expect(checkEvidenceFile({ name: 'notes.PDF', size: 2000, type: 'application/pdf' }).ok).toBe(true)
    expect(checkEvidenceFile({ name: 'photo.jpg', size: 2000, type: '' })).toMatchObject({ ok: true, mime: 'image/jpeg' })
  })
  it('rejects executables, disguised files, empty and oversized files', () => {
    expect(checkEvidenceFile({ name: 'virus.exe', size: 10, type: 'application/octet-stream' }).ok).toBe(false)
    expect(checkEvidenceFile({ name: 'script.js', size: 10, type: 'text/plain' }).ok).toBe(false)
    expect(checkEvidenceFile({ name: 'page.html', size: 10, type: 'text/html' }).ok).toBe(false)
    expect(checkEvidenceFile({ name: 'fake.png', size: 10, type: 'application/pdf' }).ok).toBe(false)
    expect(checkEvidenceFile({ name: 'noext', size: 10, type: 'image/png' }).ok).toBe(false)
    expect(checkEvidenceFile({ name: 'empty.png', size: 0, type: 'image/png' }).ok).toBe(false)
    expect(checkEvidenceFile({ name: 'big.pdf', size: 11 * 1024 * 1024, type: 'application/pdf' }).error).toMatch(/10 MB/)
  })
  it('limits avatars to small images', () => {
    expect(checkAvatarFile({ name: 'me.webp', size: 1000, type: 'image/webp' }).ok).toBe(true)
    expect(checkAvatarFile({ name: 'me.gif', size: 1000, type: 'image/gif' }).ok).toBe(false)
    expect(checkAvatarFile({ name: 'me.png', size: 3 * 1024 * 1024, type: 'image/png' }).ok).toBe(false)
  })
})

describe('invite codes', () => {
  it('normalises typed codes and links', () => {
    expect(normalizeInviteCode('ab12-cd34-ef56')).toBe('AB12CD34EF56')
    expect(normalizeInviteCode(' o0il ')).toBe('0011')
    expect(normalizeInviteCode('https://app.example/invite/AB12-CD34-EF56')).toBe('AB12CD34EF56')
    expect(formatInviteCode('AB12CD34EF56')).toBe('AB12-CD34-EF56')
  })
})

describe('misc validation', () => {
  it('emails and passwords', () => {
    expect(isValidEmail('a@b.co')).toBe(true)
    expect(isValidEmail('nope')).toBe(false)
    expect(passwordProblem('short1')).toMatch(/8/)
    expect(passwordProblem('longpassword')).toMatch(/letters and numbers/)
    expect(passwordProblem('longpass123')).toBeNull()
  })
  it('cleans file names', () => {
    expect(safeFileName('../../etc/passwd')).toBe('....etcpasswd')
    expect(safeFileName('<script>.png')).toBe('script.png')
  })
})
