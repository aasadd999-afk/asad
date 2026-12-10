# Android installation

## Option A — Install the web app (recommended, no APK needed)

Relationship Court is a Progressive Web App (PWA). Once installed it opens full-screen from its own home-screen icon, like a normal app.

1. On the Android phone, open **Google Chrome**.
2. Go to your app link (for example `https://relationship-court-xxxx.vercel.app`).
3. Sign in (optional — you can do it after installing).
4. Tap the **⋮** menu (top right) → **Install app** (some versions say **Add to Home screen** → **Install**).
   Chrome may also show an **"Install"** banner at the bottom — you can tap that instead.
5. Confirm. The **Relationship Court** icon (gold scales on navy) appears on your home screen / app drawer.

Notes:
- Updates install automatically the next time the app is opened with internet.
- The app needs internet for case data. Private case content is **not** stored offline on the phone (deliberately, for privacy).
- Samsung Internet and Edge also support "Add to Home screen".
- iPhone: open in **Safari** → Share → **Add to Home Screen**.

## Option B — Optional APK (for side-loading or Google Play)

An APK has **not** been built yet — it requires the app to be live at its final web address first, and signing keys that belong to you.
When you want one, the simplest no-code route is **PWABuilder** (by Microsoft), which wraps the live PWA as a Trusted Web Activity:

1. Deploy the app first (see DEPLOYMENT.md) and confirm Option A works.
2. Go to **pwabuilder.com**, paste your app link, click **Start**.
3. Choose **Package for stores → Android → Generate package**.
   - Package ID: e.g. `app.relationshipcourt.twa` (any unique reverse-domain name).
   - App name: `Relationship Court`. Keep the other defaults.
4. Download the zip. It contains:
   - a **.apk** (for side-loading / testing) and a **.aab** (for Google Play),
   - a **signing key** + its passwords → **store these safely; you need them for every future update**,
   - an **assetlinks.json** file.
5. Put `assetlinks.json` into this project at `public/.well-known/assetlinks.json` (create the folders), upload it to GitHub, and wait for Vercel to redeploy. Check that `https://YOUR-LINK/.well-known/assetlinks.json` opens.
   This removes the browser address bar inside the APK.
6. Install the APK on a phone: copy it to the phone, open it, and allow "Install unknown apps" for your file manager when asked.

Google Play publication additionally requires a Google Play developer account (one-time fee) — do not pay for anything unless you decide you want that.
