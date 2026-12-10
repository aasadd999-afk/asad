# Testing report — Relationship Court

Date: 10 December 2026 · All results below come from tests that were actually run in the build environment.

## Summary

| Check | Tool | Result |
|---|---|---|
| Type safety (strict TypeScript) | `npm run typecheck` | ✅ Pass, 0 errors |
| Lint | `npm run lint` (oxlint) | ✅ 0 errors (2 minor style warnings) |
| Unit tests — case timeline/stage logic, file validation, invite codes, passwords | `npm test` (Vitest) | ✅ **15 / 15 passed** |
| Database security & workflow (real migration, 3+ simulated users) | `npm run test:db` | ✅ **34 / 34 passed** |
| End-to-end in a real browser (Chrome), two partners + outsider | `npm run test:e2e` (Playwright) | ✅ **2 / 2 passed** |
| Production build + PWA service worker | `npm run build` | ✅ Pass |

## How the database tests work

The real migration file (`supabase/migrations/…sql`) is applied to a local PostgreSQL 16 database, together with a tiny stand-in for the parts of Supabase it depends on (`auth.users`, `auth.uid()`, `storage.objects`). Each test then acts **as a specific signed-in user** (`role authenticated` + their user id), so PostgreSQL's Row Level Security decides what they can see and do — exactly as on Supabase.

Users: **A** (creates the case), **B** (Aleyha, invited partner), **C** (unrelated outsider), plus extra users for edge cases.

Verified (each is a separate assertion):
- Anonymous visitors cannot read any table or call any function.
- New accounts automatically get a profile; users see only their own profile until they share a case.
- Nobody can change someone else's profile.
- Invalid input is rejected (too-short titles, unknown categories, direct inserts bypassing the app).
- A draft statement is visible only to its author.
- Inviting is blocked until the initial statement is submitted.
- Submitted statements cannot be edited or deleted — even by their author.
- **User C cannot read, write into, invite to, or report into User A's case** (cases, statements, replies, evidence, files, activity, participants, invitations, settlements).
- Invitation codes are 60-bit random, stored only as a SHA-256 hash, and the hash column is unreadable.
- A wrong code reveals nothing; a used code cannot be reused.
- Invitation preview shows only inviter name, case title and topic — never statement content.
- Case details are frozen after the partner joins.
- Nobody can write a statement or reply pretending to be the other person.
- Notifications and activity cannot be forged by clients.
- Evidence files: uploader-only folders, private to participants, only the uploader can delete; executables, oversized files and wrong types are rejected by the database.
- Avatars visible only to yourself and people you share a case with.
- Final statements open only after both are ready; each person's final statement is hidden from the other until they submit their own; one final statement per person.
- Settlement: cannot accept your own proposal; a decline leaves it unaccepted; it is "accepted" only when **both** explicitly accept the same proposal; a settled case becomes read-only.
- Expired, revoked and email-restricted invitations behave correctly; invitations to an email that registers later appear after sign-up.
- Leaving a case ends access immediately; when both leave, the case and all contents are deleted.
- Deleting an account removes the user and their content; the partner keeps the case and is notified.

## How the end-to-end test works

Playwright drives Google Chrome with **three separate browser sessions** (Arman on a desktop screen, Aleyha on a 390×844 phone screen, and an outsider). The built app talks to a **local test backend** (`tests/e2e/local-supabase.mjs`) that implements the Supabase web API used by the app (sign-up/sign-in, data queries, functions, private file storage) on top of the same local PostgreSQL + real migration, so all security rules are enforced by the database.

Flow covered in one continuous test:
landing page → form validation errors → protected page redirects to sign-in → registration ×3 → create case as draft → submit → create invitation code → outsider's wrong code and direct case URL are refused → partner opens link, registers, accepts → code cannot be reused → partner saves a private draft response (creator cannot see it) → submits → creator sees notifications → question reply → threaded reply → further statement → evidence: `.exe` rejected, consent required, image uploaded and visible to the other person through a private signed link → final statements locked → both mark ready → finals written independently (partner's hidden until own submitted) → final hearing → settlement proposed → declined with a note → new proposal → accepted → "Mutually accepted" and timeline updated → dashboard shows Completed → forgot-password → set new password → old password rejected, new one works → sign out → outsider deletes account and can no longer sign in → **no horizontal scrolling on 7 phone-sized pages** → **no browser console errors throughout**.

Second test: web app manifest (name, standalone display, 192/512/maskable icons all reachable) and an active service worker — i.e. the requirements for "Install app" on Android Chrome.

Screenshots from the run are included in `screenshots/`.

## What has NOT been tested yet (needs your accounts)

- The app against your **real hosted Supabase project** and **real Vercel URL** (the local test backend mimics Supabase's API; the hosted services must still be checked — see DEPLOYMENT.md Part 5).
- Real emails (confirmation / password-reset delivery) — the local backend does not send email.
- Installing on a physical Android phone (the installability requirements are verified automatically).
- An APK — not built (see ANDROID.md).

## Running the tests yourself (for a developer)

```bash
npm install
npm test                 # unit tests
# database + e2e tests need a local PostgreSQL (PGHOST/PGPORT/PGUSER):
npm run test:db
npx playwright test      # set CHROME_PATH if Chrome is not at /usr/bin/google-chrome
```
