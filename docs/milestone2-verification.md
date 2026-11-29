# Milestone 2 verification — 2026-11-11

Implemented in the existing NaapIt project. Tests used fictional accounts/orders in isolated MySQL 8.0.45 on port 13316, API port 18082 and Vite port 15173. The user's existing database on port 3306 was not changed. No Milestone 3 work started.

| Check | Result |
| --- | --- |
| Maven package, normal Spring dependencies | PASS, 11 tests, zero failures/errors/skips; executable JAR produced |
| Frontend parser/date/balance tests | PASS, all 4 groups |
| Vite production build | PASS |
| Real authenticated API regression scripts | PASS, create/review/idempotency and full lifecycle |
| Two owners, anonymous access, admin separation | PASS; other-shop reads/writes/payment routes return 404, anonymous 401, owner admin access 403, admin owner-order access 403 |
| CSRF and client-supplied shop ownership | PASS; missing token rejected, unexpected ownership property rejected |
| Search and filters | PASS; name, normalized phone, order number, due date/status and completed history |
| ₹1,200 quote / ₹500 advance / delivery | PASS; Delivered retains ₹700 due |
| ₹700 final payment and simultaneous identical retries | PASS; total ₹1,200, balance zero, exactly one final ledger record |
| Competing payments | PASS; two distinct ₹400 writes against ₹700 remaining accept only one |
| Quote, decimals, cancelled orders, stale edits | PASS; overpayment, invalid precision, quote below paid, stale changes and invalid status transitions rejected |
| Live Chrome desktop 1280px and phone viewport 390px | PASS; actual API/MySQL, independent sessions, no horizontal overflow or page errors |
| Telugu input and manual entry | PASS; known transcript parsed, original visible, one measurement corrected, review required and double click produces one order |
| Two browser sessions | PASS; reschedule, Ready, Delivered and final payment visible after reload in the other session |
| Lost payment response and refresh | PASS; injected response loss after real successful POST, persisted retry payload, no duplicate payment |
| Expired session | PASS; cookie removal, sign-in recovery and same-owner pending draft saved once |
| Language/settings/sign-out | PASS; Telugu/English switch, sign-out and other-owner draft separation |
| Asia/Kolkata day boundary | PASS in automated frontend tests; active queue excludes Delivered/Cancelled |
| Legacy migration | PASS; original V1 fictional row baselined then V2/V3 applied; 35.5/28/14/15 measurements, ₹500 advance, draft ID and 2030-05-18 due date survived |
| Legacy ownership mapping | PASS; inaccessible before explicit assignment, correct owner sees it afterwards, other owner gets 404; collision-free shop number; retry rejected safely |
| Legacy missing quote | PASS; unknown balance, one legacy payment with unknown timestamp/method |
| Existing-session suspension/reactivation | PASS with direct test-database status changes; admin dashboard/actions/audit are M4 |
| Backup and restore | PASS; mysqldump to a fictional backup, restore into separate schema, exact row comparison across all five tables |

The concurrent-payment test caught a MySQL repeatable-read snapshot issue: a retry returned the right total but stale payment history. Payment-history reads now use current locking reads; the complete API and browser retry checks then passed. A search SQL whitespace issue was also fixed and retested.

## Remaining verification

Physical Android keyboard microphone behaviour, Expo native app and native/web interoperability belong to M3. Phone-sized Chrome testing does not replace a physical device test. Admin dashboard, managed suspension reasons and audit history belong to M4. Hosted HTTPS, secure cookie/proxy behaviour, deployment restore drills and multi-instance operation have not been tested. Existing real shop rows must be backed up and explicitly assigned by an authorised operator.

See README for current build and setup instructions. This milestone report preserves historical MySQL verification results only; the current application uses a fresh PostgreSQL database and has no data-transfer workflow. Historical docs/verification.md records M1 results and limitations at that time; this report supersedes its environment limitations for M2.
