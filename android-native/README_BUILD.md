# Native Android APK Setup (Truecaller-Style Permissions & Call Screening)

This workspace builds and hosts the **SJ Call AI Assistant** Web App + PWA + Node.js API server. It does **not** include the Android SDK/Gradle compiler, so an installable `.apk` cannot be compiled inside this browser container.

Use the native Kotlin source files in this folder to build a real Truecaller-style Android app in **Android Studio**.

## Included Files
- `AndroidManifest.xml` — Declares `READ_CONTACTS`, `READ_PHONE_STATE`, `READ_CALL_LOG`, `ANSWER_PHONE_CALLS`, `CALL_PHONE`, `RECORD_AUDIO`, `POST_NOTIFICATIONS`, plus `MainActivity` (launcher), `SjCallScreeningService`, and `SjInCallService`.
- `app/src/main/java/com/sjcallai/assistant/MainActivity.kt` — Automatically requests all call, contacts, microphone, notification, Call Screening role (`ROLE_CALL_SCREENING`), and Default Dialer role (`ROLE_DIALER`) permissions the first time the app opens after install, and connects live status & Caller ID rule sync to the WebView.
- `app/src/main/java/com/sjcallai/assistant/PermissionHelper.kt` — Requests Android runtime permissions and system roles (`ROLE_CALL_SCREENING` and `ROLE_DIALER`).
- `app/src/main/java/com/sjcallai/assistant/SjCallScreeningService.kt` — Looks up incoming callers in Android Contacts and enforces saved rules (`allow_human_only`, `ring_then_ai`, `ai_immediate`, `block`).
- `app/src/main/java/com/sjcallai/assistant/SjInCallService.kt` — Implements the Ring-First timer; cancels AI immediately if you answer, or notifies your backend webhook if unanswered.

## How to Build the APK
1. Install **Android Studio** on a computer and create a Kotlin project (package `com.sjcallai.assistant`, minSdk 26+).
2. Merge `AndroidManifest.xml` and copy all four `.kt` files into `app/src/main/java/com/sjcallai/assistant/`.
3. Open the project and verify `MainActivity.kt` points to `https://ais-pre-dtzklgauroesyrekdxjnnj-157133176008.asia-east1.run.app`. When installed on Android, it automatically prompts for call permissions, Caller ID screening role, and Default Dialer role on first open.
4. For real two-way AI voice on Airtel/Jio/Vi cellular calls, configure your **Exotel** credentials and dial the conditional forwarding code (`**61*<ExoPhone>*11*15#`) shown inside the app's **Phone Numbers → Routing & Exotel** tab. Android blocks non-system apps from injecting audio directly into a live cellular SIM call, so carrier conditional forwarding + Exotel is the reliable production path.
5. In Android Studio, select **Build → Build Bundle(s) / APK(s) → Build APK(s)** and install the resulting `.apk` on your Android phone.
