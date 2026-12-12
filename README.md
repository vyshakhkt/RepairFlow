# RepairFlow

RepairFlow is a vehicle workshop appointment, pickup coordination and repair queue application. This repository is being built in phases; see [ARCHITECTURE.md](ARCHITECTURE.md) for the data model and roadmap.

## Current status

Core customer, workshop, and administrator workflows are implemented, including discovery, booking, rescheduling, pickup, repair tracking, notifications, and workshop verification. Type checks and production builds pass. Database-backed integration workflows still need to be run against your Supabase project before the system can be considered end-to-end verified.

## Prerequisites

- Node.js 20.12 or newer
- pnpm 11 (or the version in `package.json`)
- Supabase project (PostgreSQL) or PostgreSQL 15 or newer

## Local setup

1. Install dependencies: `pnpm install`
2. Copy `.env.example` to a single `.env` in the repository root. The Express API, Prisma CLI, and database seed load environment variables from this root file.
3. For local PostgreSQL, set `DATABASE_URL` and `DIRECT_URL` to its connection string. For Supabase, open **Project → Connect** and copy the appropriate connection strings into both values. Keep credentials private and URL-encode special characters in passwords.
4. Start both applications with `pnpm dev`.
5. Open `http://localhost:5173`. The landing page reports whether the API health endpoint is reachable.

The Vite development server proxies `/health` and `/api` to `http://localhost:4000`. The API health endpoint is also available directly at `http://localhost:4000/health`. Phase 2 health check does not require a database connection.

### Supabase connection options

Prisma migrations use `DIRECT_URL`; normal Prisma queries use `DATABASE_URL`. For the planned Render Express API, use Supabase's IPv4 Session pooler (port `5432`) for runtime and migrations unless you enable direct IPv4 connectivity. If deploying the API to a serverless host, use Supabase's Transaction pooler (port `6543`) for `DATABASE_URL`, append `pgbouncer=true`, and keep `DIRECT_URL` on a direct or Session connection for migrations. Do not use the Transaction pooler for migrations. See [Supabase's Prisma connection guide](https://supabase.com/docs/guides/database/prisma) and [connection options](https://supabase.com/docs/guides/database/connecting-to-postgres).

After adding both values to `.env`, initialize a new Supabase database with:

```sh
pnpm db:generate
pnpm db:deploy
pnpm db:seed
```

The seed creates fictional demo records and resets the demo passwords. Do not run it against a production database.

### PostgreSQL with Docker (optional)

If Docker is installed, start a local development database with:

```sh
docker run --name repairflow-postgres -e POSTGRES_USER=repairflow -e POSTGRES_PASSWORD=repairflow -e POSTGRES_DB=repairflow -p 5432:5432 -d postgres:16
```

This is a local development database using sample credentials. Do not reuse these credentials in a deployed environment.

## Useful commands

- `pnpm dev` — start API and web development servers.
- `pnpm build` — build all workspaces.
- `pnpm typecheck` — typecheck all workspaces.
- `pnpm db:generate` — generate the Prisma client.
- `pnpm db:migrate` — create/apply development migrations (requires PostgreSQL).
- `pnpm db:deploy` — apply committed migrations in deployment environments.
- `pnpm db:seed` — add or refresh demonstration records (development only).
- `pnpm --filter @repairflow/api test` — run timezone, capacity and coverage unit tests.

### Database initialization

After PostgreSQL or Supabase is reachable and `.env` contains valid `DATABASE_URL` and `DIRECT_URL` values, run:

```sh
pnpm db:generate
pnpm db:deploy
pnpm db:seed
```

For local schema iteration, use `pnpm db:migrate` instead of `pnpm db:deploy` so Prisma can create a migration. The initial PostgreSQL migration is committed under `packages/database/prisma/migrations/`. Seed execution refuses to run with `NODE_ENV=production`; all names, contact numbers, addresses, vehicles and requests are fictional.

### Development demo credentials

All demo accounts use the shared development-only password `RepairFlow-Demo-2026!`:

| Role | Email |
| --- | --- |
| Customer | `customer@repairflow.demo` |
| Workshop owner (home + emergency pickup) | `owner@repairflow.demo` |
| Workshop owner (home pickup only) | `owner.home@repairflow.demo` |
| Workshop owner (pickup disabled, pending review) | `owner.none@repairflow.demo` |
| Administrator | `admin@repairflow.demo` |

The seed is idempotent for its named demonstration records and resets their demo password. Do not use demo credentials outside a local development database.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `API_PORT` | API listening port (default 4000) |
| `WEB_ORIGIN` | Allowed browser origin for credentialed CORS |
| `VITE_API_BASE_URL` | Browser API base URL for production builds |
| `COOKIE_SECURE` | Set true behind HTTPS in production |
| `SESSION_TTL_DAYS` | Session lifetime in days (1–30, default 7) |
| `NODE_ENV` | development, test, or production |

## Authentication API

- `POST /api/auth/register/customer` — customer account and session.
- `POST /api/auth/register/workshop` — owner account, pending workshop and disabled pickup settings.
- `POST /api/auth/login` — login with email and password.
- `POST /api/auth/logout` — revoke the current session (requires CSRF token).
- `GET /api/auth/me` — return the signed-in user's safe profile and CSRF token.

Sessions use random opaque tokens stored only as SHA-256 hashes in PostgreSQL. The browser token is an HTTP-only, `SameSite=Strict` cookie; the separate CSRF cookie is readable by the same-origin client and must be mirrored in the `x-csrf-token` header for logout. State-changing auth requests must also come from the configured `WEB_ORIGIN`. Set `COOKIE_SECURE=true` in HTTPS production. Authentication needs the database migration applied first.



Customer endpoints: /api/workshops, /api/customer/profile, /api/customer/vehicles, /api/appointments/slots, /api/appointments, /api/appointments/mine, /api/pickups/nearby, /api/pickups, /api/pickups/mine, /api/repairs/mine, and /api/notifications.

Workshop-owner endpoints: /api/workshops/owner/dashboard, /api/workshops/owner/services, /api/workshops/owner/hours, /api/appointments/owner, /api/pickups/settings, /api/pickups/owner, /api/pickups/technicians, and /api/repairs/owner. Administrator routes are under /api/admin.

## Deployment

The intended deployment is Vercel for the web app, Render for the API, and managed PostgreSQL. Deployment configuration and production security review will be added after the local workflows are implemented. No deployment has been performed.
