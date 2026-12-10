import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const SHOTS = 'test-results/screens'
mkdirSync(SHOTS, { recursive: true })
const PW = 'Sunrise2026'
const consoleErrors: string[] = []

async function person(browser: Browser, mobile = false): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } })
  const page = await ctx.newPage()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) consoleErrors.push(`${page.url()} :: ${m.text()}`) })
  page.on('pageerror', (e) => consoleErrors.push(`${page.url()} :: ${e.message}`))
  return { ctx, page }
}

async function register(page: Page, name: string, email: string, next = '') {
  await page.goto(`/register${next}`)
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PW)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Create account' }).click()
}

const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Case sections' }).getByRole('link', { name, exact: true }).click()
const dialog = (page: Page) => page.getByRole('dialog')

test('two partners complete a full case; an outsider is kept out', async ({ browser }) => {
  const A = await person(browser)
  const B = await person(browser, true)
  const C = await person(browser)

  // ---------------------------------------------------------------- landing & validation
  await A.page.goto('/')
  await expect(A.page.getByRole('heading', { level: 1 })).toContainText('A calmer way')
  await A.page.screenshot({ path: `${SHOTS}/01-landing-desktop.png`, fullPage: true })
  await B.page.goto('/')
  await B.page.screenshot({ path: `${SHOTS}/02-landing-mobile.png`, fullPage: true })

  await A.page.goto('/register')
  await A.page.getByRole('button', { name: 'Create account' }).click()
  await expect(A.page.getByText('Enter a valid email address.')).toBeVisible()
  await expect(A.page.getByText('Use at least 8 characters.')).toBeVisible()
  await A.page.goto('/dashboard')
  await expect(A.page).toHaveURL(/\/login\?next=/)

  // ---------------------------------------------------------------- registration
  await register(A.page, 'Arman', 'arman@example.com')
  await expect(A.page.getByRole('heading', { level: 1 })).toContainText('Arman')
  await register(C.page, 'Outsider', 'outsider@example.com')
  await expect(C.page.getByRole('heading', { level: 1 })).toContainText('Outsider')

  // ---------------------------------------------------------------- create case (draft → submit)
  await A.page.getByRole('link', { name: 'New case' }).first().click()
  await A.page.getByLabel('Case title').fill('The weekend plans')
  await A.page.getByLabel('Short description').fill('What happened when Saturday plans changed')
  await A.page.getByLabel('Main issue').selectOption('time_attention')
  await A.page.getByLabel('When did it happen?').fill('Last Saturday')
  await A.page.getByLabel('Your statement').fill('When our plans changed at the last minute, I felt unimportant. I would like us to understand what happened.')
  await A.page.getByRole('button', { name: 'Save as draft' }).click()
  await expect(A.page).toHaveURL(/\/cases\/[0-9a-f-]{36}$/)
  const caseUrl = new URL(A.page.url()).pathname
  await expect(A.page.getByText('Finish your initial statement')).toBeVisible()
  await A.page.getByRole('button', { name: 'Submit statement' }).click()
  await dialog(A.page).getByRole('button', { name: 'Submit', exact: true }).click()
  await expect(A.page.getByText('Invite your partner', { exact: true })).toBeVisible()

  // ---------------------------------------------------------------- invitation
  await A.page.getByRole('button', { name: 'Create invitation' }).click()
  const code = (await A.page.locator('p.font-mono').innerText()).trim()
  expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/)
  await A.page.screenshot({ path: `${SHOTS}/03-invitation-created.png`, fullPage: true })

  // outsider with a wrong code learns nothing; and cannot open the case URL
  await C.page.goto('/invite/ZZZZ-ZZZZ-ZZZZ')
  await expect(C.page.getByText(/Invitation not found/)).toBeVisible()
  await C.page.goto(caseUrl)
  await expect(C.page.getByRole('heading', { name: 'Page not found' })).toBeVisible()

  // partner registers through the invite link and accepts
  await B.page.goto(`/invite/${code}`)
  await expect(B.page).toHaveURL(/\/login\?next=/)
  await B.page.getByRole('link', { name: 'Create an account' }).click()
  await register(B.page, 'Aleyha', 'aleyha@example.com', `?next=${encodeURIComponent(`/invite/${code}`)}`)
  await expect(B.page.getByRole('heading', { name: 'Arman invited you to a case' })).toBeVisible()
  await B.page.screenshot({ path: `${SHOTS}/04-invite-mobile.png`, fullPage: true })
  await B.page.getByRole('button', { name: 'Accept & join' }).click()
  await expect(B.page).toHaveURL(new RegExp(`${caseUrl}$`))
  await expect(B.page.getByText('Read the statement and write your response')).toBeVisible()

  // the code cannot be reused
  await C.page.goto(`/invite/${code}`)
  await expect(C.page.getByText(/This invitation is accepted/)).toBeVisible()

  // ---------------------------------------------------------------- partner response (draft is private)
  await tab(B.page, 'Statements')
  await B.page.getByLabel('My perspective').fill('I was held up at work and did not message in time.')
  await B.page.getByLabel('What hurt me').fill('Feeling like I did it on purpose.')
  await B.page.getByLabel('Your response').fill('Thank you for writing this. I understand why it felt that way, and I want to explain my side.')
  await B.page.getByRole('button', { name: 'Save draft' }).click()
  await expect(B.page.getByText(/Draft saved/)).toBeVisible()

  await A.page.goto(`${caseUrl}/discussion`)
  await expect(A.page.getByText(/Waiting for Aleyha to submit their response/)).toBeVisible()
  await expect(A.page.getByText('I was held up at work')).toHaveCount(0)

  await B.page.getByRole('button', { name: 'Submit response' }).click()
  await dialog(B.page).getByRole('button', { name: 'Submit', exact: true }).click()
  await expect(B.page.getByText('I was held up at work')).toBeVisible()

  // ---------------------------------------------------------------- notifications + replies
  await A.page.goto('/notifications')
  await expect(A.page.getByText('Aleyha submitted their response')).toBeVisible()
  await expect(A.page.getByText('Aleyha accepted your invitation')).toBeVisible()
  await A.page.getByText('Aleyha submitted their response').click()
  await expect(A.page).toHaveURL(new RegExp(`${caseUrl}/discussion$`))
  const responseCard = A.page.locator('article').filter({ hasText: 'Partner response' })
  await responseCard.getByRole('button', { name: 'Respond to this statement' }).click()
  await responseCard.getByLabel('Type of reply').selectOption('question')
  await responseCard.getByLabel('Your reply').fill('Could you have sent a quick text?')
  await responseCard.getByRole('button', { name: 'Post' }).click()
  await expect(responseCard.getByText('Could you have sent a quick text?')).toBeVisible()

  await B.page.reload()
  const bCard = B.page.locator('article').filter({ hasText: 'Partner response' })
  await expect(bCard.getByText('Could you have sent a quick text?')).toBeVisible()
  await bCard.getByRole('button', { name: 'Reply', exact: true }).click()
  await bCard.getByLabel('Your reply').fill('Yes, and I am sorry I did not. My phone was in a meeting room.')
  await bCard.getByRole('button', { name: 'Post' }).click()
  await expect(bCard.getByText(/replying to Arman/)).toBeVisible()
  await B.page.screenshot({ path: `${SHOTS}/05-discussion-mobile.png`, fullPage: true })

  // further statement by A
  await A.page.reload()
  await A.page.getByRole('button', { name: 'Add a further statement' }).click()
  await A.page.getByLabel('Further statement').fill('Thank you for explaining. Knowing it was a meeting helps a lot.')
  await A.page.getByRole('button', { name: 'Submit statement' }).click()
  await dialog(A.page).getByRole('button', { name: 'Submit', exact: true }).click()
  await expect(A.page.getByText('Knowing it was a meeting helps a lot.')).toBeVisible()
  await A.page.screenshot({ path: `${SHOTS}/06-discussion-desktop.png`, fullPage: true })

  // ---------------------------------------------------------------- evidence
  await tab(B.page, 'Evidence')
  await B.page.locator('input[type=file]').setInputFiles({ name: 'virus.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') })
  await expect(B.page.getByText('This type of file is not allowed.')).toBeVisible()
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  await B.page.locator('input[type=file]').setInputFiles({ name: 'calendar.png', mimeType: 'image/png', buffer: png })
  await B.page.getByLabel('Explanation').fill('My work calendar for that afternoon.')
  await B.page.getByRole('button', { name: 'Add to case' }).click()
  await expect(B.page.getByText('Please confirm you have the right to share this.')).toBeVisible()
  await B.page.getByRole('checkbox').check()
  await B.page.getByRole('button', { name: 'Add to case' }).click()
  await expect(B.page.getByText('Added. Only the two of you can see it.')).toBeVisible()
  await A.page.goto(`${caseUrl}/evidence`)
  await expect(A.page.getByText('My work calendar for that afternoon.')).toBeVisible()
  await expect(A.page.locator('img[src*="/storage/v1/object/sign/evidence/"]')).toHaveCount(1)

  // ---------------------------------------------------------------- finals
  await A.page.goto(`${caseUrl}/final`)
  await expect(A.page.getByText('Final statements are not open yet')).toBeVisible()
  await A.page.goto(`${caseUrl}/discussion`)
  await A.page.getByRole('button', { name: "I'm ready for final statements" }).click()
  await expect(A.page.getByRole('button', { name: 'I want to keep discussing' })).toBeVisible()
  await B.page.goto(`${caseUrl}/discussion`)
  await B.page.getByRole('button', { name: "I'm ready for final statements" }).click()
  await expect(B.page.getByText('Final statements are open →')).toBeVisible()

  await A.page.goto(`${caseUrl}/final`)
  await A.page.getByLabel('What I want you to understand').fill('Being included in plans matters to me.')
  await A.page.getByLabel('What I am willing to do differently').fill('Ask before assuming.')
  await A.page.getByRole('button', { name: 'Submit final statement' }).click()
  await dialog(A.page).getByRole('button', { name: 'Submit', exact: true }).click()
  await expect(A.page.getByText('Aleyha has not submitted their final statement yet.', { exact: false })).toBeVisible()

  await B.page.goto(`${caseUrl}/final`)
  await expect(B.page.getByText(/Hidden until you submit yours/)).toBeVisible()
  await expect(B.page.getByText('Being included in plans matters to me.')).toHaveCount(0)
  await B.page.getByLabel('What I accept responsibility for').fill('Not sending a message.')
  await B.page.getByLabel('What I need going forward').fill('Patience when work runs late.')
  await B.page.getByRole('button', { name: 'Submit final statement' }).click()
  await dialog(B.page).getByRole('button', { name: 'Submit', exact: true }).click()
  await expect(B.page.getByText('Being included in plans matters to me.')).toBeVisible()

  // ---------------------------------------------------------------- hearing
  await A.page.goto(`${caseUrl}/hearing`)
  await expect(A.page.getByText('It is not a verdict.')).toBeVisible()
  await expect(A.page.getByText('Patience when work runs late.')).toBeVisible()
  await expect(A.page.getByText('Could you have sent a quick text?')).toBeVisible()
  await A.page.screenshot({ path: `${SHOTS}/07-hearing-desktop.png`, fullPage: true })

  // ---------------------------------------------------------------- settlement: decline, then mutual acceptance
  await tab(A.page, 'Settlement')
  await A.page.getByRole('button', { name: /Respectful Closure/ }).click()
  await A.page.getByRole('button', { name: 'Share proposal' }).click()
  await expect(A.page.getByText('Your proposal')).toBeVisible()

  await B.page.goto(`${caseUrl}/settlement`)
  await expect(B.page.getByText('Proposal from Arman')).toBeVisible()
  await B.page.getByLabel('Your note').fill('I would rather keep trying.')
  await B.page.getByRole('button', { name: 'Decline' }).click()
  await dialog(B.page).getByRole('button', { name: 'Decline' }).click()
  await expect(B.page.getByText('Not accepted')).toBeVisible()
  await B.page.getByRole('button', { name: /Mutual Reconciliation/ }).click()
  await B.page.getByLabel('Your conditions or suggestions').fill('A weekly check-in on Sundays.')
  await B.page.getByRole('button', { name: 'Share proposal' }).click()
  await B.page.screenshot({ path: `${SHOTS}/08-settlement-mobile.png`, fullPage: true })

  await A.page.reload()
  await expect(A.page.getByText('Proposal from Aleyha')).toBeVisible()
  await A.page.getByRole('button', { name: 'Accept', exact: true }).click()
  await dialog(A.page).getByRole('button', { name: 'Yes, I accept' }).click()
  await expect(A.page.getByText('Mutually accepted').first()).toBeVisible()
  await expect(A.page.getByRole('heading', { name: 'Mutual Reconciliation' })).toBeVisible()
  await A.page.screenshot({ path: `${SHOTS}/09-settled-desktop.png`, fullPage: true })

  // timeline + dashboard reflect the outcome
  await tab(A.page, 'Overview')
  await expect(A.page.getByText('Settlement Accepted')).toBeVisible()
  await A.page.screenshot({ path: `${SHOTS}/10-overview-timeline.png`, fullPage: true })
  await A.page.goto('/dashboard')
  await expect(A.page.getByRole('heading', { name: /Completed/ })).toBeVisible()
  await A.page.screenshot({ path: `${SHOTS}/11-dashboard-desktop.png`, fullPage: true })
  await B.page.goto('/dashboard')
  await expect(B.page.getByRole('heading', { name: /Completed/ })).toBeVisible()
  await B.page.screenshot({ path: `${SHOTS}/12-dashboard-mobile.png`, fullPage: true })

  // ---------------------------------------------------------------- password reset & logout & login
  await A.page.goto('/forgot-password')
  await A.page.getByLabel('Email').fill('arman@example.com')
  await A.page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(A.page.getByText('Check your email')).toBeVisible()
  await A.page.goto('/reset-password')
  await A.page.getByLabel('New password', { exact: true }).fill('Moonlight2027')
  await A.page.getByLabel('Confirm new password').fill('Moonlight2027')
  await A.page.getByRole('button', { name: 'Update password' }).click()
  await expect(A.page.getByText('Your password was updated')).toBeVisible()
  await A.page.getByLabel('Email').fill('arman@example.com')
  await A.page.getByLabel('Password').fill(PW)
  await A.page.getByRole('button', { name: 'Sign in' }).click()
  await expect(A.page.getByText('That email and password combination was not recognised.')).toBeVisible()
  await A.page.getByLabel('Password').fill('Moonlight2027')
  await A.page.getByRole('button', { name: 'Sign in' }).click()
  await expect(A.page).toHaveURL(/\/dashboard$/)
  await A.page.goto('/profile')
  await A.page.getByRole('main').getByRole('button', { name: 'Sign out' }).click()
  await expect(A.page).toHaveURL(/\/login$/)

  // ---------------------------------------------------------------- outsider deletes their account
  await C.page.goto('/profile')
  await C.page.getByRole('button', { name: 'Delete my account' }).click()
  await dialog(C.page).getByLabel('Type "DELETE" to confirm').fill('DELETE')
  await dialog(C.page).getByRole('button', { name: 'Delete permanently' }).click()
  await expect(C.page).toHaveURL(/\/login\?deleted=1$/)
  await expect(C.page.getByText('Your account and your contributions have been permanently deleted.')).toBeVisible()
  await C.page.getByLabel('Email').fill('outsider@example.com')
  await C.page.getByLabel('Password').fill(PW)
  await C.page.getByRole('button', { name: 'Sign in' }).click()
  await expect(C.page.getByText('That email and password combination was not recognised.')).toBeVisible()

  // ---------------------------------------------------------------- no horizontal scrolling on phone-sized screens
  for (const p of ['/dashboard', caseUrl, `${caseUrl}/discussion`, `${caseUrl}/evidence`, `${caseUrl}/hearing`, `${caseUrl}/settlement`, '/profile']) {
    await B.page.goto(p)
    await B.page.waitForLoadState('networkidle')
    const overflow = await B.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, `horizontal overflow on ${p}`).toBeLessThanOrEqual(1)
  }

  expect(consoleErrors, consoleErrors.join('\n')).toEqual([])
})

test('PWA: manifest and service worker are served and valid', async ({ page }) => {
  await page.goto('/')
  const manifest = await (await page.request.get('/manifest.webmanifest')).json()
  expect(manifest.name).toBe('Relationship Court')
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
  for (const i of manifest.icons) expect((await page.request.get(i.src)).status()).toBe(200)
  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    return reg.active?.scriptURL ?? null
  })
  expect(sw).toMatch(/\/sw\.js$/)
})
