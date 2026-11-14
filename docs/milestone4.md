# Milestone 4 — 14 November 2026

Implemented: protected admin dashboard at /admin, counts by shop status, shop name/email search, registration dates, required reason and confirmation for suspension/reactivation, transactionally stored audit history. Existing ADMIN provisioning and server role checks are reused. V4 adds only admin_audit; no shop/order rows are replaced. Admin responses expose account metadata, not customer orders or payment records.

Verified against isolated fictional MySQL on port 13316: admin login/search/suspend, existing owner session denied, suspended login denied, reactivation and owner login, both audit entries, required reason, stale-request rejection, owner denial on all admin routes, admin denial on orders. Existing M2 API regression passed. Maven package passed with 11 tests; web tests passed all 4 groups; Vite build passed.

Remaining: browser-level admin interaction check, full cross-surface review, pagination controls beyond the first 100 dashboard results, period-based signup counts and visual polish. Physical Android/Motorola acceptance remains pending. No claim of hosted or physical-device verification.

## Run

Use the existing README database environment variables. Back up before upgrading. For an M2/M3 Flyway-managed database, leave NAAPIT_BASELINE_LEGACY unset: V4 applies automatically.

~~~powershell
cd C:/Devlopment/Codex/NaapIt
./scripts/provision-account.ps1 -Email 'your-admin@example.com' -Role ADMIN
cd backend
mvn package
java -jar target/order-book-0.1.0.jar
~~~

The provisioner prompts for database and new account passwords; no default credentials. If Maven is not on PATH, use the IntelliJ Maven executable documented in README.

In another terminal:

~~~powershell
cd C:/Devlopment/Codex/NaapIt/frontend
npm run dev
~~~

Open http://localhost:5173/admin and sign in as the admin. A shop owner is routed to the tailor app and cannot call admin APIs. On deployment, route /admin to the Vite index.html through the same-origin HTTPS frontend. Spring continues to enforce permissions on /api/admin/**.

Run node scripts/verify-admin.mjs with dedicated fictional NAAPIT_TEST_EMAIL/PASSWORD and NAAPIT_TEST_ADMIN_EMAIL/PASSWORD, plus NAAPIT_BASE_URL. This test changes a test shop's account status; never use a real shop. On uncertain action results, refresh and inspect audit history before repeating: the version check prevents duplicate status changes.
