# BUILD_STATUS — Relationship Court

_Last updated: 10 December 2026_

## Overall status

**Code complete and tested locally. Not yet deployed** — deployment needs your own Supabase, GitHub and Vercel accounts (free). Follow DEPLOYMENT.md; it takes about 30–45 minutes.

## Completed features

- [x] Registration, login, logout, password reset (email link), change password
- [x] Profile: display name, private profile photo, account deletion
- [x] Create case: title, description, 9 categories, incident period, statement, save draft / submit
- [x] Secure invitations: single-use 12-character code + link, expiry (1–30 days), revoke, optional email restriction, decline, in-app notice to invited email
- [x] Partner response with optional guided prompts, private drafts
- [x] Discussion: replies, questions, clarifications, replies to replies, further statements, chronological record; every item shows author, date/time, status and stage
- [x] Submitted statements and replies are permanent (no secret edits) — enforced in the database
- [x] Evidence: images, screenshots, PDF/Word/text documents, written notes, explanations, consent confirmation, type/size validation, executables blocked, private storage, remove own items
- [x] Final statements (5 prompts), written independently — partner's hidden until you submit yours
- [x] Final hearing reflection screen (no verdicts, no labels)
- [x] Mutual settlement: 5 options, conditions, accept/decline with notes, withdraw; "mutually accepted" only when both accept
- [x] 11-stage case timeline (done / now / skipped / pending)
- [x] Dashboard: welcome, active, pending invitations, waiting for me, waiting for partner, completed, recent activity, notifications
- [x] In-app notifications for all required events, unread badge
- [x] Leave case (either person, any time); case deleted when both leave
- [x] Report abuse on case, statement, reply or evidence
- [x] Privacy & safety page; plain-language retention rules
- [x] Row Level Security on every table; private storage buckets with per-case policies; no anonymous access; no secret keys in the frontend
- [x] Responsive design (phones → desktops), premium neutral case-file style
- [x] PWA: manifest, icons (incl. maskable), service worker, installable; private data never cached offline
- [x] Optional, clearly-labelled demo data script (`supabase/seed/demo_seed.sql`)

## Pending / not done

- [ ] Deployment to Supabase + Vercel (needs your accounts — blocked on you)
- [ ] Verification on the live URL and a physical Android phone
- [ ] Optional email notifications for case events (only in-app notifications are implemented; account emails are sent by Supabase)
- [ ] Optional APK (instructions in ANDROID.md; not built)

## Tests run and results

| Suite | Result |
|---|---|
| TypeScript strict typecheck | ✅ pass |
| Lint | ✅ 0 errors |
| Unit tests | ✅ 15/15 |
| Database security tests (A, B, outsider C) | ✅ 34/34 |
| End-to-end browser tests (2 partners + outsider, desktop + phone) | ✅ 2/2 |
| Production build | ✅ pass |

Details: TESTING.md.

## Configuration still required

1. Supabase project + run `supabase/migrations/20261210000000_relationship_court.sql` once.
2. Email: turn off "Confirm email" **or** set up custom SMTP (see DEPLOYMENT.md — important so your partner can register).
3. Vercel env vars `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
4. Supabase Auth → URL Configuration: Site URL + Redirect URL for your Vercel address.

## Deployment status

**Not deployed.** No live URL exists yet.

## Known limitations

- Only one partner per case (by design: two participants).
- An invitation code is shown once; if lost, create a new one (the old one stops working).
- In-app notifications refresh every 30 seconds and when the app regains focus (not instant push).
- Reports are stored for the app operator to review in the Supabase dashboard; there is no admin screen in the app.
- Leaving a case removes your uploaded files; files belonging to a case are otherwise removed by their uploaders' leave/delete actions. If an account is removed directly from the Supabase dashboard (not through the app), that person's files would remain in storage but be unreachable.
- Database backups kept by Supabase follow Supabase's own retention schedule.
- The local test backend imitates Supabase's API; final confirmation on the hosted service is part of DEPLOYMENT.md Part 5.
