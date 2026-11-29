# NaapIt

NaapIt is a Telugu-first, voice-assisted order book for independent tailoring shops. This repository contains an MVP for blouse orders, a responsive tailor web app, an Android-first Expo app, and a platform admin dashboard. All surfaces use one Python API and PostgreSQL database.

## Current status

This is a hackathon MVP under development, not a production deployment. The web order lifecycle, owner sign-in, shop isolation, search, payments and admin suspension/reactivation are implemented. Admin API checks passed; browser-level admin testing is still pending. The Expo Android bundle was built, but installation, microphone and native session behaviour have not been verified on a physical Android phone. A web-to-APK wrapper has not been built.

The web app has a browser speech recognition button, keyboard dictation and manual entry. Browser voice recognition may require HTTPS, microphone permission, internet and a compatible browser. It may send audio to the browser provider. Natural Telugu / Roman Telugu / English and spoken numbers can be misheard or misfilled. It does not reliably extract full conversational orders, spoken delivery dates or every measurement. Always review and correct the draft before saving. The Expo app currently uses keyboard dictation; it does not have the same browser microphone flow.

## Implemented features

- Shop-owner sign-in, first-time shop setup, Telugu/English preference, sign-out and session recovery.
- New order by typed text, keyboard dictation or the web microphone. Original transcript and extracted fields remain visible and editable on Review. A draft can be discarded, and a confirmed draft ID prevents duplicate order creation.
- New orders require a customer phone number, blouse measurements in inches, agreed total price, advance and due date; notes are optional. Phone number and total price must also be present when saving an order edit. Voice parsing recognizes phone labels and the Telugu “మొత్తం” / “motham” total-price label. Today groups active orders using Asia/Kolkata. Search by name, phone or order number, filter by status/date and view history.
- Edit and reschedule orders with optimistic version checks. Received → In progress → Ready → Delivered, plus cancellation of active orders. Delivered and cancelled orders remain in history.
- Decimal payment ledger for money collected outside the app. Shows quote, advance, payment history, total paid and balance. Idempotent payment requests and transactional locking prevent duplicate retries and concurrent overpayment. Legacy orders without a quote retain an unknown balance; new orders require a total price.
- Platform admin dashboard at /admin. Search shops, create shops with ready-to-use owner accounts, see status and registration date, suspend or reactivate with confirmation and reason, and review status-change audit history. Admins set the owner's initial password; no invitation email is sent. Admin endpoints enforce roles server-side and do not expose customer order details. The dashboard currently displays up to 100 shops and the latest 100 audit entries; period-based sign-up counts remain to be built.
- Versioned PostgreSQL migrations create the API schema.

## Stack and structure

| Area | Technology / location |
| --- | --- |
| API | Python 3.11+, FastAPI, Psycopg, Alembic in backend/ |
| Data | PostgreSQL 16+ |
| Web | React 19, Vite in frontend/ |
| Android | Expo React Native in mobile/ |
| Shared parser | shared/transcript.js, used by web and mobile |
| Tests | backend/tests, scripts/ and mobile/test/ |
| Operations | docs/ and PowerShell provisioning scripts |

Authentication uses BCrypt password hashes, server-side sessions and CSRF protection. The mobile client stores session material with Expo SecureStore. The server derives shop identity from the signed-in account and checks suspension on protected requests. Do not commit API keys, passwords, customer data, backups or signing keys.

## Clone and start

Ask the repository owner for access to this private repository. To work from the development branch:

~~~bash
git clone --branch develop https://github.com/vjaddepalli/naapit.git
cd naapit
~~~

For component-specific setup, see the [backend README](backend/README.md) and
[frontend README](frontend/README.md). To run the database, API and web app in
containers, see the [Docker README](DOCKER_README.md).

Requirements: PostgreSQL 16+, Python 3.11+, and Node 24.3+ (24.x recommended for Expo). Internet is needed to install dependencies.

For a disposable local PostgreSQL database, use the included Compose service:

~~~powershell
$env:NAAPIT_DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Choose a PostgreSQL password' -AsSecureString)).Password
$env:NAAPIT_DB_URL = 'postgresql://127.0.0.1:5432/naapit'
$env:NAAPIT_DB_USER = 'naapit'
docker compose up -d db
~~~

Alternatively, copy `.env.example` to `.env` in the repository root and set
the database password there. Compose and the backend both read this file; it
is ignored by Git. The backend accepts either a `NAAPIT_DB_URL` PostgreSQL URL
or individual `NAAPIT_DB_HOST`, `NAAPIT_DB_PORT`, `NAAPIT_DB_NAME`,
`NAAPIT_DB_USER` and `NAAPIT_DB_PASSWORD` settings.

This is a fresh application setup: PostgreSQL migrations create the schema, and no customer or order data is seeded from JSON or other files. Never point tests at a real shop database.

### Admin login and account setup on Windows

On a fresh database, the Alembic migrations create a POC admin account:

~~~powershell
Email:    admin@example.test
Password: 1234
~~~

These shared credentials are for local POC use only. Do not expose this account
or deployment to the public internet; remove or replace the fixed seed with a
unique, strong admin credential before any public deployment. If
`admin@example.test` already exists, the migration preserves that account and
does not reset its password or role.

After signing in at `/admin`, use **Add shop and owner** to create shops and
their owner accounts through the UI. Set the owner's initial password there
and share it securely; no invitation email is sent. To add other accounts,
the provisioning script prompts for a password and does not print it:

~~~powershell
.\scripts\provision-account.ps1 -Email 'another-admin@example.test' -Role ADMIN
~~~

Passwords must be non-empty and at most 72 UTF-8 bytes. The script refuses to
overwrite existing accounts. It can also provision a standalone owner, who
completes shop setup at first sign-in.

### Start the API and web app

With the database configured in the repository-root `.env` file or in the
process environment:

~~~powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --app-dir src --host 127.0.0.1 --port 8080 --no-access-log
~~~

If Windows Application Control blocks database driver binaries, follow the
Windows-specific workaround in the [backend README](backend/README.md).

In another terminal:

~~~powershell
cd frontend
npm ci
npm run dev
~~~

Open http://localhost:5173 and sign in as an owner. An owner provisioned
directly through the script enters a shop name and chooses a language at first
sign-in. Sign in to http://localhost:5173/admin using the POC credentials above
to add shops and owners. The Vite dev server proxies /api to the loopback API
on port 8080.

For other operating systems, run `python -m app.cli provision` from `backend/` with `NAAPIT_PROVISION_EMAIL`, `NAAPIT_PROVISION_ROLE` and `NAAPIT_PROVISION_PASSWORD` set in the process environment. Clear the password variable immediately afterward. The command validates inputs and never prints the password. Do not pass a password on a command line or commit it to a file.

### Android development build

The Expo project requires the sibling shared/ directory. Follow [Android setup](docs/android-setup.md) for an emulator or physical phone, SDK setup, adb reverse, local HTTP development configuration and the physical-device checklist. A physical Android device is needed to validate its keyboard microphone, secure session storage and installation. An APK that wraps the web app is a proposed hackathon option and is not yet implemented.

## How to test

In separate terminals, with the services running and fictional accounts:

~~~powershell
cd frontend
npm test
npm run build
cd ../backend
python -m unittest discover -s tests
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
- For a private HTTPS pilot, serve the web app and /api under the same HTTPS origin, proxy to the loopback API, set NAAPIT_COOKIE_SECURE=true, use a dedicated PostgreSQL account, keep database/backups private, and avoid logging request bodies.

## Collaboration

The repository is private. The owner must grant the collaborator access in GitHub before they can clone or push. Work on develop or a feature branch and open a pull request for review. Branch access does not itself grant repository access.

Historical test reports: [M2](docs/milestone2-verification.md), [M3](docs/milestone3-verification.md), [M4](docs/milestone4.md).
