# Backend setup

The backend is a FastAPI application using PostgreSQL and Alembic.

## Project layout

```text
backend/
  migrations/       PostgreSQL schema migrations
  src/app/routers/  HTTP routes grouped by API area
  src/app/services/ Database and business logic grouped by domain
  src/app/          Application setup, dependencies and shared code
  tests/            Backend unit tests
```

## Requirements

- Python 3.11 or newer
- PostgreSQL 16 or newer

## 1. Start PostgreSQL

The repository includes a local PostgreSQL service in `compose.yaml`. From the
repository root, create the ignored `.env` file and set a local password:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
docker compose up -d db
```

Compose creates a database named `naapit` and a user named `naapit`, listening
on `127.0.0.1:5432`. The backend also loads the root `.env` file automatically.
Keep it private; Git ignores it. To use an existing PostgreSQL server, create
an empty database and update the connection settings instead.

## 2. Create the Python environment

From the repository root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

If PowerShell blocks activation, use `.\.venv\Scripts\python.exe` instead of
`python` in the commands below.

### Windows Application Control

If Windows blocks Psycopg's bundled binary or SQLAlchemy's C extension, use the
pure-Python Psycopg implementation with the installed PostgreSQL `libpq.dll`.
For this machine, set the following in each PowerShell window used to run the
API or provisioning command (adjust the PostgreSQL version path if yours differs):

```powershell
$env:PSYCOPG_IMPL = 'python'
$env:Path = 'C:\Program Files\PostgreSQL\19\bin;' + $env:Path
```

Rebuild SQLAlchemy without its optional C extensions once per virtual
environment, after installing requirements:

```powershell
$env:DISABLE_SQLALCHEMY_CEXT = '1'
python -m pip install --force-reinstall --no-deps --no-binary=sqlalchemy "sqlalchemy>=2,<3"
Remove-Item Env:DISABLE_SQLALCHEMY_CEXT
```

## 3. Configure the PostgreSQL connection

The backend reads the repository-root `.env` file automatically. Either set
`NAAPIT_DB_URL` to a PostgreSQL URL, or leave it unset and provide individual
fields. For the included Compose service, the example file already has the
individual fields configured:

```dotenv
NAAPIT_DB_HOST=127.0.0.1
NAAPIT_DB_PORT=5432
NAAPIT_DB_NAME=naapit
NAAPIT_DB_USER=naapit
```

`NAAPIT_DB_PASSWORD` is set in `.env` too. Process environment variables
override `.env` values. For a hosted PostgreSQL service, update the URL or
individual host, port, database, user and password fields. Set
`NAAPIT_DB_SSLMODE` if your provider requires a particular SSL mode.

## 4. Sign in as the POC platform admin

On a fresh database, the Alembic migrations create this POC-only admin:

| Email | Password |
| --- | --- |
| `admin@example.test` | `1234` |

These shared credentials are for local POC use only. Do not expose this account
or deployment to the public internet; remove or replace the fixed seed with a
unique, strong admin credential before any public deployment. The migration
does not overwrite an existing case-insensitive match for this email, so a
pre-existing account keeps its password and role.

After signing in to the frontend at `/admin`, use **Add shop and owner** to
create a shop and its ready-to-use owner account; choose an initial password
and share it with the owner securely. No invitation email is sent. To create
additional admin or standalone owner accounts, run the provisioning script
from the repository root; it prompts securely and refuses to overwrite an
existing account:

```powershell
.\scripts\provision-account.ps1 -Email 'another-admin@example.test' -Role ADMIN
```

Omit `-Role ADMIN` to provision an owner, who completes shop setup on their
first sign-in. Passwords must be non-empty and no more than 72 UTF-8 bytes.

To apply migrations explicitly, run this from `backend/`:

```powershell
python -m alembic upgrade head
```

## 5. Start the API

From the `backend` directory, with PostgreSQL configured in the root `.env`
file or process environment:

```powershell
python -m uvicorn app.main:app --app-dir src --host 127.0.0.1 --port 8080 --no-access-log
```

The API listens at `http://127.0.0.1:8080`; its interactive API schema is at
`http://127.0.0.1:8080/docs`. Pending PostgreSQL migrations run automatically
at startup. Leave the API running while starting the frontend in another
terminal. Press **Ctrl+C** to stop it.

## 6. Run tests

The focused unit tests do not require a running database:

```powershell
python -m unittest discover -s tests -v
```

Compile-check the backend modules:

```powershell
python -m compileall -q src tests
```

## Configuration

| Variable | Purpose | Default |
| --- | --- | --- |
| `NAAPIT_DB_URL` | Optional PostgreSQL URL; takes precedence over individual settings | Unset |
| `NAAPIT_DB_HOST` | PostgreSQL host | `127.0.0.1` |
| `NAAPIT_DB_PORT` | PostgreSQL port | `5432` |
| `NAAPIT_DB_NAME` | PostgreSQL database name | `naapit` |
| `NAAPIT_DB_USER` | PostgreSQL user | `postgres` |
| `NAAPIT_DB_PASSWORD` | PostgreSQL password | Empty |
| `NAAPIT_DB_SSLMODE` | PostgreSQL SSL mode | `prefer` |
| `NAAPIT_DB_CONNECT_TIMEOUT` | Connection timeout in seconds | `10` |
| `NAAPIT_AUTO_MIGRATE` | Apply pending PostgreSQL migrations on API startup | `true` |
| `NAAPIT_COOKIE_SECURE` | Set secure session cookies when serving over HTTPS | `false` |

Alembic is the schema migration tool. The migration environment and revision
files live under `backend/migrations/`; the app applies them on startup unless
`NAAPIT_AUTO_MIGRATE=false`.

For frontend setup, see the [frontend README](../frontend/README.md). For
database configuration, use the repository-root `.env.example`.

The application starts without customer, order or other business data.
Alembic creates the schema and the POC admin account above. Admins can then
create shops and their owners from the web dashboard.
