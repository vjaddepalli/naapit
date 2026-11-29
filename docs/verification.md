# Milestone 1 verification — 11 November 2026

Milestone 1 code is implemented. Layered checks passed; a full live browser → Spring Boot → the user's MySQL run remains pending. Milestone 2 has not started.

| Check actually run | Result |
|---|---|
| Frontend production build | PASS |
| Four Node test groups: Telugu/English/Roman parsing, original input, missing values, India midnight, history, balances | PASS |
| Java source compiled with javac, Java 17 target, cached Spring dependencies | PASS |
| Eleven JUnit/MockMvc controller tests with mocked JDBC | PASS |
| Production V1/V2 SQL against an isolated fictional MySQL 8.0.45 database | PASS |
| Desktop and phone-width Chrome UI, simulated API | PASS |
| Normal Maven build and Flyway startup | BLOCKED: uncached dependencies and network restriction |
| Live API/database requests, including current concurrent-request tests | PENDING: local connections blocked |
| mysqldump and restore workflow | PENDING: MySQL client access blocked |
| Physical-phone keyboard microphone with new screens | PENDING |

## MySQL evidence

An isolated fictional legacy row retained its original draft ID, customer, garment, all four measurements, advance and due date through V2. Its quote stayed NULL, status became RECEIVED and version became zero. A repeated insert kept the original values. A current-version reschedule succeeded and a stale edit affected zero rows. The row progressed through IN_PROGRESS, READY and DELIVERED, retaining ₹700 outstanding on a ₹1,200 quote with ₹500 advance.

The isolated server wrote this result before shutting down:

```json
{"result":"PASS","rows":1,"bust":35.50,"advance":500.00,"deliveryDate":"2031-06-19","status":"DELIVERED"}
```

The fictional legacy draft ID was 11111111-1111-4111-8111-111111111111. Original values were bust 35.50, waist 28.25, shoulder 14.00, length 15.75 inches, advance ₹500, and due date 2030-05-18.

These are real MySQL DDL/data checks, not a Flyway startup or HTTP concurrency test. Your saved database was not modified by this session.

## Server and browser checks

Eleven server tests cover the status graph, missing orders, skipped stages, stale status, exact status retry, invalid fields, quote below advance, missing version, missing confirmation, valid rescheduling and stale rescheduling. They ran through the cached JUnit launcher using an explicit Mockito JVM agent. JDBC was mocked.

Chrome tests opened a fictional existing order, rescheduled it, retried a lost response, marked it Ready and Delivered, checked ₹700 still due, and verified Today/history. They also tested stale-edit recovery, the known Telugu example, correcting a measurement, confirmation reset after editing, duplicate click, refresh, and blank manual entry. No browser errors or horizontal overflow at 390px were found. API responses were simulated.

Screenshots: [desktop](screenshots/desktop-order.png), [phone width](screenshots/mobile-order.png). Phone-width testing does not verify a real keyboard microphone.

## Remaining acceptance gate

Start PostgreSQL and the backend using the current README instructions. Restart the backend and frontend. From the project root run:

```powershell
node scripts/verify-orders.mjs
node scripts/verify-lifecycle.mjs
```

Both should print PASS. They add fictional orders and do not edit existing customer records. Open a fictional legacy order in the browser and repeat reschedule → Start work → Ready → Delivered; refresh and confirm history. Retest the known Telugu example on the phone. Review these results before Milestone 2.
