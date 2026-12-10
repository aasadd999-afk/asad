# Deploying Relationship Court — step by step

You do not need to write any code. You will create three free accounts, copy two values, and click a few buttons.
Total time: about 30–45 minutes.

> Everything below uses **free plans**. Nothing here requires a credit card or buying a domain.
> Screens on these websites change from time to time — if a button has a slightly different name, look for the closest match.

---

## Part 1 — Create the backend (Supabase)

1. Go to **supabase.com** and sign up (signing in with GitHub is easiest — see Part 3 if you do not have GitHub yet).
2. Click **New project**.
   - **Name:** `relationship-court`
   - **Database password:** click *Generate*, then save it somewhere safe (a password manager). You will not need it for normal use.
   - **Region:** choose the one closest to you and your partner.
   - Leave the other options as they are, and click **Create new project**. Wait 1–2 minutes until it finishes.
3. **Create the database tables and security rules:**
   1. In the left menu, open **SQL Editor** → **New query**.
   2. Open the file `supabase/migrations/20261210000000_relationship_court.sql` from this project in any text editor (Notepad, TextEdit), select everything, copy it.
   3. Paste it into the SQL Editor and click **Run**.
      If Supabase warns that the query contains "destructive operations", that refers to the safe `drop policy if exists` lines — click **Run this query**.
   4. You should see **"Success. No rows returned."** Run this file **only once**.
4. **Check that it worked:** left menu → **Table Editor**. You should see tables such as `cases`, `statements`, `invitations`, each marked as protected by RLS (Row Level Security). Left menu → **Storage** should show two **private** buckets: `evidence` and `avatars`.
5. **Copy your two connection values:** left menu → **Project Settings** (gear icon) → **API Keys** (or **API** / **Data API**).
   - **Project URL** — looks like `https://abcdefghijk.supabase.co`
   - **Publishable key** (newer projects, starts with `sb_publishable_`) **or** the legacy **`anon` `public`** key (a long text starting with `eyJ`). Either works.
   - ⚠️ **Never** copy the `service_role` / **secret** key into the app. It is not needed anywhere.

### Email settings (important)

Supabase sends account-confirmation and password-reset emails. Its **built-in** email sender is meant for testing: it sends only a few emails per hour and, on newer projects, may only deliver to addresses of your own Supabase team. That would block your partner from confirming their account.

Choose **one** option:

- **Simplest (recommended to start):** left menu → **Authentication** → **Sign In / Providers** (or **Providers**) → **Email** → turn **off "Confirm email"** → Save.
  People can then sign up and start immediately. Password-reset emails still use the built-in sender, so they may be slow or limited.
- **Best for long-term use:** **Authentication** → **Emails** → **SMTP Settings** → enable custom SMTP using a free email-sending service (for example Resend or Brevo, both have free tiers). Follow that service's "Supabase SMTP" instructions. Then confirmation and reset emails work reliably for everyone.

---

## Part 2 — Put the code on GitHub

1. Go to **github.com** and create a free account if you do not have one.
2. Click **+** (top right) → **New repository**.
   - **Name:** `relationship-court`
   - Choose **Private**.
   - Do **not** tick "Add a README". Click **Create repository**.
3. On the empty repository page, click **"uploading an existing file"**.
4. Unzip `relationship-court-source.zip` on your computer. Open the unzipped `relationship-court` folder, select **everything inside it** (including the `src`, `public`, `supabase`, `tests` folders and files like `package.json`), and drag it into the GitHub upload area.
   *Tip:* hidden files such as `.gitignore` and `.env.example` may not be visible on Mac/Windows — that is fine, the app still works.
5. Scroll down and click **Commit changes**.

> Alternative: if you create the empty repository and tell me its name in this chat, I can push the code to it for you (I will ask before doing anything).

---

## Part 3 — Publish the website (Vercel)

1. Go to **vercel.com** and sign up **with GitHub** (Hobby / free plan).
2. Click **Add New…** → **Project** → find `relationship-court` → **Import**. (If it is not listed, click "Adjust GitHub App Permissions" and allow access to that repository.)
3. Vercel detects **Vite** automatically. Do not change the build settings.
4. Open **Environment Variables** and add two:

   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | your Project URL from Part 1, step 5 |
   | `VITE_SUPABASE_ANON_KEY` | your publishable / anon key from Part 1, step 5 |

5. Click **Deploy**. After 1–2 minutes you get a link like `https://relationship-court-xxxx.vercel.app`. **Copy it.**
   (If you open it and see "connection settings needed", the variables were missing: add them under **Settings → Environment Variables**, then **Deployments → ⋯ → Redeploy**.)

---

## Part 4 — Tell Supabase your website address

1. In Supabase: **Authentication** → **URL Configuration**.
2. **Site URL:** paste your Vercel link, e.g. `https://relationship-court-xxxx.vercel.app`
3. **Redirect URLs** → **Add URL:** `https://relationship-court-xxxx.vercel.app/**` (your link followed by `/**`). Save.

This makes confirmation and password-reset emails send people back to your app.

---

## Part 5 — Test the live app (10 minutes)

Use two different email addresses (for example yours and your partner's, or a second address of your own) — ideally one on your phone and one on a computer.

1. Open your Vercel link → **Get started** → create account 1.
2. **New case** → fill it in → **Submit statement** → **Create invitation** → copy the code.
3. In a private/incognito window (or on the other device), open the link → create account 2 → **Accept & join**.
4. Account 2: **Statements** tab → write and submit a response.
5. Account 1: check **Alerts** shows the notification; reply to the response.
6. Try **Evidence** with a small image.
7. Both: **I'm ready for final statements** → write final statements → **Final hearing** → **Settlement** → propose and accept.
8. Privacy check: create a third account and open the case address (copy it from the browser bar of account 1). It must say **"Page not found"**.

If something fails, note the step and the message shown, and share it with me.

---

## Part 6 — Install on Android

See **ANDROID.md**. In short: open your link in **Chrome** on the phone → menu **⋮** → **Install app** (or **Add to Home screen**).

---

## Updating the app later

Change files on GitHub (or upload new versions) → Vercel automatically rebuilds and publishes within a minute or two.
Database changes would come as a **new** SQL file to run once in the SQL Editor; never re-run the original setup file on a live project.

## Optional: demo content

`supabase/seed/demo_seed.sql` creates one clearly-labelled **[DEMO]** case between two accounts you have already registered (for example yours and your partner's). Put the two email addresses in the file, then run it in the SQL Editor. Leaving the case in the app deletes it.

## Reviewing abuse reports

Reports made with the **Report** button are stored in the `reports` table. Review them in Supabase → **Table Editor** → `reports`, and update the `status` column when handled.
