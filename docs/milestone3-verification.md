# Milestone 3 verification — 11 November 2026 (IST)

Implementation: Android-first Expo React Native app, shared M2 parser, existing API and MySQL. No API/schema changes, live customer-data changes, public deployment or Milestone 4 admin work.

| Check | Environment | Result |
| --- | --- | --- |
| Android JavaScript compilation | Expo 58 / Metro / Hermes on Windows | PASS, Android bundle exported |
| Native Android project generation | Expo prebuild, no Gradle assembly | PASS |
| Release manifest | Generated Android project | PASS: cleartext disabled, backup disabled, app audio permission removed |
| Mobile core tests | Node, injected transport/storage | PASS, 6 groups: parser, dates/amounts, retry persistence, write-failure and double-tap guards, sessions, Unicode storage/account separation |
| Backend package and regression tests | Java 25 / Maven | PASS, 11 tests; runnable JAR |
| Existing frontend tests | Node | PASS, 4 groups |
| Existing Vite production build | Windows | PASS |
| Existing API regression scripts | Real Spring Boot and isolated MySQL 8.0.45 | PASS, all three scripts, including isolation/concurrent payments/stale edits |
| Existing web browser regression | Real Chrome, desktop and phone-sized viewport | PASS, including Telugu review, failed-response payment retry and session recovery |
| Mobile client → web → mobile client | Production mobile transport/parser in Node plus real Chrome web UI/API/MySQL | PASS, one reviewed order, corrected measurement, web reschedule and valid transitions through Ready, mobile client refreshed matching data |
| Mobile payment → web | Same integration environment | PASS, ₹500 advance, Delivered with ₹700 due, ₹700 final payment, response loss, client recreation and retry: one final payment, web paid in full |
| Emulator or physical phone | No Android SDK, adb or connected device available | NOT RUN |
| APK/Gradle assembly and installation | Requires Android toolchain | NOT RUN |
| Physical keyboard microphone and native SecureStore/cookie round-trip | Requires Android device | NOT RUN |
| Hosted HTTPS and pilot deployment | No host provisioned | NOT RUN |

The automated interoperability test initially read status before the web request completed. It now waits for the actual Ready/Delivered status display before querying from the mobile client, and passed. The test does not substitute a mocked API for the cross-surface flow.

Data tests used the existing isolated fictional verification database on port 13316, API 18082 and Vite 15173. The real shop database on 3306 was not modified. The Android transport's explicit cookie handling was also inspected against the installed Expo Android fetch implementation; native runtime acceptance still needs a device.

The code is implemented and automated checks pass. Milestone 3 device acceptance remains open. Follow [android-setup.md](android-setup.md) to install a development build and run the physical-device checklist before calling the Android workflow verified. The platform admin dashboard remains Milestone 4.
