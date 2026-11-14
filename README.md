# NaapIt

NaapIt is a Telugu-first, voice-assisted order book for independent tailoring shops. This repository contains an MVP for blouse orders, a responsive tailor web app, an Android-first Expo app, and a platform admin dashboard. All surfaces use one Spring Boot API and MySQL database.

## Current status

This is a hackathon MVP under development, not a production deployment. The web order lifecycle, owner sign-in, shop isolation, search, payments and admin suspension/reactivation are implemented. Admin API checks passed; browser-level admin testing is still pending. The Expo Android bundle was built, but installation, microphone and native session behaviour have not been verified on a physical Android phone. A web-to-APK wrapper has not been built.

The web app has a browser speech recognition button, keyboard dictation and manual entry. Browser voice recognition may require HTTPS, microphone permission, internet and a compatible browser. It may send audio to the browser provider. Natural Telugu / Roman Telugu / English and spoken numbers can be misheard or misfilled. It does not reliably extract full conversational orders, spoken delivery dates or every measurement. Always review and correct the draft before saving. The Expo app currently uses keyboard dictation; it does not have the same browser microphone flow.

## Implemented features

- Shop-owner sign-in, first-time shop setup, Telugu/English preference, sign-out and session recovery.
- New order by typed text, keyboard dictation or the web microphone. Original transcript and extracted fields remain visible and editable on Review. A draft can be discarded, and a confirmed draft ID prevents duplicate order creation.
- Blouse measurements in inches, customer name and optional phone, notes, quote, advance and due date. Today groups active orders using Asia/Kolkata. Search by name, phone or order number, filter by status/date and view history.
- Edit and reschedule orders with optimistic version checks. Received → In progress → Ready → Delivered, plus cancellation of active orders. Delivered and cancelled orders remain in history.
- Decimal payment ledger for money collected outside the app. Shows quote, advance, payment history, total paid and balance. Idempotent payment requests and transactional locking prevent duplicate retries and concurrent overpayment. Unknown legacy quotes produce an unknown balance.
- Platform admin dashboard at /admin. Search shops, see status and registration date, suspend or reactivate with confirmation and reason, and view audit history. Admin endpoints enforce roles server-side and do not expose customer order details. The dashboard currently displays up to 100 shops and the latest 100 audit entries; period-based sign-up counts remain to be built.
- Flyway migrations V1–V4 preserve legacy order values. Legacy rows remain inaccessible to owners until explicitly assigned to the correct shop.

## Stack and structure

| Area | Technology / location |
| --- | --- |
| API | Java 17+, Spring Boot, Spring Security, JDBC, Flyway in backend/ |
| Data | MySQL 8.0.16+ |
| Web | React 19, Vite in frontend/ |
| Android | Expo React Native in mobile/ |
| Shared parser | shared/transcript.js, used by web and mobile |
| Tests | backend/src/test, scripts/ and mobile/test/ |
| Operations | docs/ and PowerShell provisioning scripts |

Authentication uses BCrypt password hashes, server-side sessions and CSRF protection. The mobile client stores session material with Expo SecureStore. The server derives shop identity from the signed-in account and checks suspension on protected requests. Do not commit API keys, passwords, customer data, backups or signing keys.

## Clone and start

Ask the repository owner for access to this private repository. To work from the development branch:

~~~bash
git clone --branch develop https://github.com/vjaddepalli/naapit.git
cd naapit
~~~

Requirements: MySQL 8.0.16+, Java 17+, Maven, and Node 24.3+ (24.x recommended for Expo). The API and web have been tested locally on Windows with MySQL 8.0, Java 25 and Node 24. Internet is needed to install dependencies.

For a new disposable local database, create it in MySQL Workbench or the MySQL CLI:

~~~sql
CREATE DATABASE naapit_dev CHARACTER SET utf8mb4;
~~~

For an existing original NaapIt database, stop the old API, back it up and read [database upgrade and legacy assignment](docs/database-upgrade.md) first. Do not enable Flyway baselining unless the legacy schema has been checked. Never point tests at a real shop database.

### Configure and provision accounts on Windows

Open PowerShell in the repository root. Replace the database username and URL if needed. The scripts prompt for the new account passwords and do not print them. Passwords must have 12 or more characters and at most 72 UTF-8 bytes.

~~~powershell
$env:NAAPIT_DB_URL = 'jdbc:mysql://127.0.0.1:3306/naapit_dev'
$env:NAAPIT_DB_USER = 'root'
$env:NAAPIT_DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'MySQL password' -AsSecureString)).Password

.\scripts\provision-account.ps1 -Email 'owner@example.test'
.\scripts\provision-account.ps1 -Email 'admin@example.test' -Role ADMIN
~~~

The scripts require Maven. If it is not on PATH, pass -Maven with the full path to mvn.cmd. The account passwords are chosen during provisioning; these email addresses are fictional examples, not pre-created accounts. Provisioning is an offline command and refuses to overwrite existing accounts. On a fresh database, Flyway creates tables during the first provisioning run.

### Start the API and web app

In the same terminal with database environment variables:

~~~powershell
cd backend
mvn package
java -jar target/order-book-0.1.0.jar
~~~

In another terminal:

~~~powershell
cd frontend
npm ci
npm run dev
~~~

Open http://localhost:5173 and sign in as the owner. On first use enter a shop name and choose a language. Admins can sign in at http://localhost:5173/admin. The Vite dev server proxies /api to the loopback API on port 8080. Existing orders with NULL shop_id need explicit mapping before they appear; see docs/database-upgrade.md.

For other operating systems, provision using the Java JAR with --spring.main.web-application-type=none and the NAAPIT_PROVISION_EMAIL, NAAPIT_PROVISION_ROLE and NAAPIT_PROVISION_PASSWORD environment variables. Clear the password variable immediately afterward. See backend/src/main/java/in/naapit/Provisioning.java for the validation and environment names. Do not pass a password on a command line or commit it to a file.

### Android development build

The Expo project requires the sibling shared/ directory. Follow [Android setup](docs/android-setup.md) for an emulator or physical phone, SDK setup, adb reverse, local HTTP development configuration and the physical-device checklist. A physical Android device is needed to validate its keyboard microphone, secure session storage and installation. An APK that wraps the web app is a proposed hackathon option and is not yet implemented.

## How to test

In separate terminals, with the services running and fictional accounts:

~~~powershell
cd frontend
npm test
npm run build
cd ../backend
mvn package
cd ../mobile
npm test
npm run export
~~~

The API verification scripts require fictional test owners/admin in a disposable database. Set NAAPIT_BASE_URL, NAAPIT_TEST_EMAIL, NAAPIT_TEST_PASSWORD, NAAPIT_TEST_EMAIL_B, NAAPIT_TEST_PASSWORD_B, NAAPIT_TEST_ADMIN_EMAIL and NAAPIT_TEST_ADMIN_PASSWORD, then run from the repository root:

~~~powershell
node scripts/verify-orders.mjs
node scripts/verify-lifecycle.mjs
node scripts/verify-milestone2.mjs
node scripts/verify-admin.mjs
~~~

These scripts write fictional orders or change test-shop status. Browser tests additionally require Playwright and Chrome; see [Android setup](docs/android-setup.md) and [Milestone 2 verification](docs/milestone2-verification.md) for environment variables. Integration checks using mobile client code in Node are not physical Android tests. Record actual results and failures when testing.

Known sample for typed input or keyboard dictation:

> పేరు లక్ష్మి. ఛాతీ 34, నడుము 28, భుజం 14, పొడవు 15, అడ్వాన్స్ 300.

Review the transcript and every field, add a delivery date, confirm and save. On another device sign in as the same shop owner, open the order and reschedule it. Mark Ready using valid transitions. A ₹1,200 quote and ₹500 advance leave ₹700 due even after delivery. Record the final payment only after receiving it outside the app.

## Current limitations and deployment

- Physical Android acceptance and hosted HTTPS verification are pending. The natural conversational speech extraction requested for NaapIt still needs implementation and real-device testing.
- The admin UI needs browser-level testing, pagination and period-based sign-up reporting. There is no public registration or password reset UI.
- Sessions and the login rate limit are in memory. API restart requires sign-in; multi-instance deployment needs shared sessions and rate limiting.
- For a private HTTPS pilot, serve the web app and /api under the same HTTPS origin, proxy to the loopback API, set NAAPIT_COOKIE_SECURE=true, use a dedicated MySQL account, keep database/backups private, and avoid logging request bodies. See the database upgrade guide for backup/restore and mapping.

## Collaboration

The repository is private. The owner must grant the collaborator access in GitHub before they can clone or push. Work on develop or a feature branch and open a pull request for review. Branch access does not itself grant repository access.

Historical test reports: [M2](docs/milestone2-verification.md), [M3](docs/milestone3-verification.md), [M4](docs/milestone4.md).
