# Relationship Court

A private, structured case-file app where two partners explain their perspectives, respond to each other, write final statements, and decide together on a way forward. It never judges, never declares a winner, and nothing is agreed unless both people accept it.

**Stack:** React 19 + TypeScript + Tailwind CSS 4 (Vite) · Supabase (Postgres, Auth, Storage, Row Level Security) · Vercel · installable PWA.

## Documents

- **DEPLOYMENT.md** — step-by-step: Supabase → GitHub → Vercel → live link
- **ANDROID.md** — install on Android; optional APK
- **USER_GUIDE.md** — how both partners use the app
- **TESTING.md** — what was tested and the results
- **BUILD_STATUS.md** — done / pending / known limitations

## Project layout

```
src/                      the app (pages, components, logic)
src/lib/caseState.ts      timeline & "whose turn" logic (unit-tested)
supabase/migrations/      the complete database: tables, security rules, functions, storage
supabase/seed/            optional demo case (clearly labelled [DEMO])
tests/db/                 database security tests (3 users)
tests/e2e/                browser tests + local Supabase-compatible test backend
public/                   icons, favicon
vercel.json               hosting config (SPA routing, security headers)
```

## Local development (developers)

```bash
npm install
cp .env.example .env.local     # add your Supabase URL + publishable/anon key
npm run dev
```
