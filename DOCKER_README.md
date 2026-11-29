# Run NaapIt with Docker

This guide runs the PostgreSQL database, Python API, and web frontend in
containers. You do not need to install Python or Node.js on the host. The
existing [compose.yaml](compose.yaml) remains available for running only the
database during local, non-Docker development.

## Requirements

- Docker Desktop on Windows or Docker Engine with the Docker Compose plugin
- The Docker service running

Run all commands from the repository root.

## Configure the database password

Create the ignored `.env` file and set a private PostgreSQL password in it:

```powershell
Copy-Item .env.example .env
notepad .env
```

Replace the `NAAPIT_DB_PASSWORD` example value with a password of your choice.
Keep `.env` private; it is ignored by Git.

## Build and start the application

```powershell
docker compose -f compose.yaml -f compose.apps.yaml up --build -d
```

Compose starts PostgreSQL, waits for it to be healthy, starts the API, applies
pending migrations automatically, and then starts the frontend.
When both Compose files are used, PostgreSQL is available to the other
containers as `db:5432` and is not published on a host port.

- Web app: [http://localhost:5173](http://localhost:5173)
- Admin dashboard: [http://localhost:5173/admin](http://localhost:5173/admin)
- API documentation: [http://localhost:8080/docs](http://localhost:8080/docs)

On a fresh database, sign in to the admin dashboard with:

| Email | Password |
| --- | --- |
| `admin@example.test` | `1234` |

These are shared POC credentials. Do not expose this account or deployment to
the public internet. Remove or replace the fixed seed with a unique, strong
admin credential before any public deployment. If the database already has an
account with this email, the migration preserves it and does not reset its
password or role.

From the admin dashboard, use **Add shop and owner** to create a shop and its
owner account. The frontend and API share one browser origin; Nginx forwards
`/api` requests to the API container.

## Useful commands

Show service status:

```powershell
docker compose -f compose.yaml -f compose.apps.yaml ps
```

Follow logs:

```powershell
docker compose -f compose.yaml -f compose.apps.yaml logs -f api frontend db
```

Stop the containers while keeping database data:

```powershell
docker compose -f compose.yaml -f compose.apps.yaml down
```

Rebuild after changing application source:

```powershell
docker compose -f compose.yaml -f compose.apps.yaml up --build -d
```

The PostgreSQL data is stored in the `postgres` named volume and survives
`down` and container rebuilds. To permanently delete the database and all its
data, run `docker compose -f compose.yaml -f compose.apps.yaml down -v`.

The web port defaults to `5173`. To use another local port, set
`NAAPIT_WEB_PORT` in `.env`, for example `NAAPIT_WEB_PORT=5180`, and restart
Compose. The API is published on `127.0.0.1:8080`. The full-app Compose setup does not
publish PostgreSQL on the host. If you run only the base database Compose file
for local development, PostgreSQL is published on `127.0.0.1:5432` by default;
set `NAAPIT_DB_HOST_PORT` in `.env` to change that host port if needed.

## Running only PostgreSQL

For the existing local-development workflow, start just the database:

```powershell
docker compose up -d db
```

Then follow the regular Python and frontend steps in the [root README](README.md),
[backend README](backend/README.md), and [frontend README](frontend/README.md).
