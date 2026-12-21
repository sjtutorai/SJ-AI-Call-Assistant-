# Android Installation & Native APK Guide

## Option 1 — Install Immediately on Android (Recommended Today)
SJ Call AI Assistant is configured as an installable Progressive Web App (PWA).
1. Open the live app URL in **Chrome on Android**.
2. Tap **Install App** in the top header (or Chrome menu → **Install app** / **Add to Home screen**).
3. Launch **SJ Call AI** full-screen from your Android home screen.
4. Open **Live Voice → Incoming Ring → AI** to test the Ring-First → AI takeover call flow immediately.

## Option 2 — Build a Native Android APK (Requires Local Android Studio)
> This web workspace cannot compile native APK/AAB binaries directly because Android SDK, Gradle, and Java are not installed in this container.

To wrap this app into an Android APK locally:
```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```
Then in Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## Real Cellular Call Handling (Ring First, Then AI Takes Over)
- Android browsers/PWAs cannot intercept native SIM cellular calls directly.
- To handle real phone calls with **ring registered phone first → AI continues after N seconds**:
  1. Set your **Registered person's phone number**, **Ring Me First**, and **Ring duration** in **Phone Numbers**.
  2. Configure Exotel credentials (`EXOTEL_API_KEY`, `EXOTEL_API_TOKEN`, `EXOTEL_ACCOUNT_SID`, `EXOTEL_SUBDOMAIN`, `EXOTEL_WEBHOOK_SECRET`) on your deployed backend.
  3. Dial the conditional forwarding GSM code shown in **Phone Numbers** (`**61*<ExoPhone>*11*<seconds>#`) on your phone so unanswered calls automatically forward to your AI agent webhook (`/api/v1/webhooks/telephony/incoming`).
- For a full **default dialer** native APK without carrier forwarding, implement Android's `InCallService` / `CallScreeningService` (Kotlin) inside the `android/` project and bridge unanswered calls to your backend WebSocket (`/ws/live`).
