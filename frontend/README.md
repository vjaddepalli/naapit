# Frontend setup

The frontend is a React application built and served by Vite. It connects to
the Python backend through Vite's `/api` proxy during local development.

## Requirements

- Node.js 24.3 or newer (24.x recommended)
- npm
- The backend running locally for sign-in and API-backed screens; see
  [backend setup](../backend/README.md)

## 1. Install frontend dependencies

From the repository root, open a separate terminal from the one running the
backend:

```powershell
cd frontend
npm ci
```

`npm ci` installs the exact versions from `package-lock.json`.

## 2. Start the development server

```powershell
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). On a fresh local database,
sign in to [the admin dashboard](http://localhost:5173/admin) with
`admin@example.test` and password `1234`. These shared credentials are for
local POC use only; do not expose this account or deployment to the public
internet. The migration preserves any pre-existing account with that email
and does not reset its password or role.

Use **Add shop and owner** to create ready-to-use shops and owner accounts.
Admins set each owner's initial password and share it securely; no invitation
email is sent. Owners can then sign in and use the order book. See the
[backend README](../backend/README.md) for database and account setup.

For new orders, customer phone number and agreed total price are required, as
are the measurements, advance and delivery date. Phone number and total price
are also required when saving order edits. Voice dictation can fill the phone
and total using labels such as “phone number” and “మొత్తం” / “motham”; review
and correct every extracted value before confirming.

By default, Vite forwards requests under `/api` to
`http://127.0.0.1:8080`, where the backend listens. Start the backend first and
keep it running in its own terminal. To use a different backend URL, set
`NAAPIT_API_TARGET` before starting Vite:

```powershell
$env:NAAPIT_API_TARGET = 'http://127.0.0.1:8080'
npm run dev
```

Keep the `/api` prefix on requests; the frontend API client adds that prefix
automatically. Do not put database credentials, account passwords, or other
secrets in frontend environment variables; frontend values are exposed to the
browser.

Press **Ctrl+C** to stop the development server.

## 3. Run frontend checks

Run the frontend tests:

```powershell
npm test
```

Create a production bundle:

```powershell
npm run build
```

Vite writes the generated static files to `frontend/dist/`. A production host
must serve those files and proxy `/api` to the backend under the same origin
for the existing session-cookie authentication flow.

For the API, PostgreSQL, and account provisioning steps, see
[the backend README](../backend/README.md). The root
[README](../README.md) also documents mobile development and repository-level
verification scripts.
