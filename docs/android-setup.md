# NaapIt Android — Milestone 3

The Expo app lives in `mobile/`. It uses the existing Spring Boot API, owner accounts and MySQL orders. There is no separate mobile database and no M3 schema migration. The original parser now lives in `shared/transcript.js`; web and Android import that same implementation.

## Requirements

- Node 24.3+ (24.x) and npm are recommended; tested with Node 24.14. SDK 58 also supports Node 22.13+ (22.x).
- Existing M2 API/MySQL and an already provisioned owner. Follow the root README to provision accounts and explicitly map legacy rows.
- For a local Android development build: Android Studio, its SDK/platform tools, the JDK required by the generated Gradle project, and either a connected phone with USB debugging or a running emulator. Use the current [Expo local Android setup](https://docs.expo.dev/guides/local-app-development/).
- Keep the entire NaapIt directory together: Metro needs the sibling `shared/` directory. Do not copy only `mobile/`.

SDK 58.0.24 and its compatible React Native 0.88.1 dependencies are locked in `mobile/package-lock.json`. Use `npm ci`; do not independently upgrade React Native. A development build is the recommended route. Expo Go is not the verification target and may require a matching SDK version.

## Local USB/emulator run

Start MySQL and the API as described in README, then the existing Vite web app. The API can keep listening on 127.0.0.1:8080. Use a dedicated fictional test shop for acceptance checks.

Connect the phone or start an emulator. In PowerShell, with Android platform-tools on PATH:

```powershell
adb devices
adb reverse tcp:8080 tcp:8080
adb reverse tcp:8081 tcp:8081
cd C:\Devlopment\Codex\NaapIt\mobile
npm ci
$env:EXPO_PUBLIC_API_URL = 'http://127.0.0.1:8080/api'
$env:NAAPIT_LOCAL_HTTP = 'true'
npx expo prebuild --platform android --no-install
npx expo run:android --device
```

Choose the connected phone or emulator. The explicit local HTTP flag enables Android cleartext only for local testing. The URL includes `/api`. `localhost` without adb reverse refers to the phone itself. If Metro needs restarting, run `npx expo start --dev-client --localhost` with the same environment variables and reverse rules. Multiple connected devices require `adb -s DEVICE_SERIAL reverse ...`.

On a physical phone, enable a Telugu keyboard and keyboard voice typing (for example in Gboard). Tap NaapIt's input field, then the keyboard microphone. NaapIt does not record audio or request microphone permission; the keyboard handles speech recognition. A keyboard may need its own microphone permission and Internet connection. Emulator text injection is not proof of speech recognition.

For an HTTPS pilot, set EXPO_PUBLIC_API_URL to your real HTTPS API origin, remove NAAPIT_LOCAL_HTTP, regenerate the native configuration and build. Use the M2 HTTPS/cookie settings on the server. Environment changes affecting native cleartext policy require rebuilding the app. Do not ship the local HTTP build. Never put passwords or database credentials in Expo public environment variables. `eas.json` contains optional build profiles, but no EAS project, signing credentials or hosted build was created here. Ensure the cloud build includes the full repository and shared directory before using EAS.

## Owner workflow

1. Sign in with the existing owner; first-use shop setup and Telugu/English selection are supported.
2. New order accepts keyboard dictation, typed text or manual entry. Review shows the original transcript, editable fields, inches, rupees and an explicit YYYY-MM-DD date. Missing required fields stay empty and are marked on confirmation. Any edit clears confirmation.
3. Open Today or Orders. Today uses Asia/Kolkata; search includes name, phone and order number, status and due-date filters. Delivered/cancelled orders remain in history. Lists load 100 rows at a time, with Load more, Refresh and Retry.
4. Details supports rescheduling, valid status transitions, cancellation and version-checked edits. Use Refresh order after a web change. Refresh/reload discards the current unsaved detail edit; save it first if needed.
5. Payment history includes the original advance. Enter a quote before collecting more money when an old quote is unknown. Record cash, UPI or other money already received outside the app. Delivery does not waive a balance.
6. Settings changes the shop name/language and signs out. Uninstalling the app removes local drafts; saved orders remain on the server.

## Session, draft and retry behaviour

The app uses the existing Spring Security session and CSRF endpoints. `expo/fetch` sends the session cookie explicitly, with its automatic cookie jar disabled. Session rotation is saved through Expo SecureStore. Credentials are used only for login; passwords are never persisted. Sessions still expire after the server's inactivity timeout or restart.

SecureStore holds account/server-scoped drafts and pending requests. Large Unicode drafts are split into small chunks with a manifest committed last. A failed write prevents a new request from being sent. There is no background offline sync; retries are explicit. On uncertain results the exact payload, draft/payment ID and destination are retained, including across process restart. Resolve a pending save before another write or normal sign-out. Validation/conflict failures allow discarding the rejected request and reloading before editing. Server version checks remain authoritative.

After session expiry the app asks for sign-in and hides customer screens. Signing back into the same owner resumes work; another account receives a different storage scope. The app does not automatically replay pending writes after sign-in. Review and tap Retry pending save. Sign-out invalidates the server session and removes this account's local work. A suspended shop is blocked using the same server checks as the web app.

## Automated commands

```powershell
cd mobile
npm test
npm run export
npx expo prebuild --platform android --no-install
cd ../frontend
npm test
npm run build
cd ../backend
mvn package
```

From the project root, set the dedicated fictional-account environment variables documented in README, plus NAAPIT_WEB_URL and the Playwright/Chrome paths. With the API and Vite running:

```powershell
node scripts/verify-orders.mjs
node scripts/verify-lifecycle.mjs
node scripts/verify-milestone2.mjs
node scripts/verify-browser.mjs
node scripts/verify-milestone3.mjs
```

The M3 interoperability script uses the production mobile client in Node and the actual desktop web UI. Its storage adapter is an in-memory test substitute; it does not claim Android execution or native SecureStore verification. Build output is an Android Hermes JavaScript bundle, not an installable APK. See the verification report for the exact boundary.

## Required physical-device acceptance

Use fictional customer data and the same owner on Android and web:

- Dictate: `పేరు లక్ష్మి. ఛాతీ 34, నడుము 28, భుజం 14, పొడవు 15, అడ్వాన్స్ 300.` Verify original input and extracted fields; correct bust to 35.5, enter quote 1200, advance 500 and a due date. Confirm twice quickly; find exactly one order.
- Web: search that order, reschedule it, select Start work then Mark Ready. Android: Refresh order and compare date, status and measurement.
- Deliver the order, verify ₹700 due, record ₹700 on Android and refresh web: total paid ₹1,200, balance zero. Retry a saved pending payment after a simulated lost response; check one final payment record.
- Force-stop/reopen the app with a pending request; confirm the same request is offered. Test SecureStore persistence, offline Retry, Telugu keyboard layout, touch targets, keyboard overlap and hardware Back.
- Restart the API to expire the session. Verify customer screens hide when the next request is rejected; sign in as the same owner and retry the retained draft. Then sign out and sign into the second owner; verify isolation.
- Test Today around India midnight, search/status/date filters, completed history, concurrent edits, language changes, HTTPS and release-network policy on the actual device.

References: [Expo fetch](https://docs.expo.dev/versions/latest/sdk/expo/), [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/), [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/).
