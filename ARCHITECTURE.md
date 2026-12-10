# RepairFlow architecture and roadmap

## Phase 1: repository inspection and architecture

### System architecture

RepairFlow is a TypeScript monorepo with three deployable pieces:

- `apps/web`: React, Vite, React Router, Tailwind and a typed API client.
- `apps/api`: Express REST API with validation, services, authentication and authorization.
- `packages/database`: Prisma schema, PostgreSQL migrations and development seed data.

The browser talks only to the API. The API owns business rules and accesses PostgreSQL through Prisma. Authentication uses opaque, random session tokens stored as hashes in the database and delivered through HTTP-only cookies. Mutating cookie-authenticated requests use CSRF tokens and same-site cookie settings. Roles are `CUSTOMER`, `WORKSHOP_OWNER`, and `ADMIN`; API resources are further scoped to their owning user or workshop.

### Core data model

`User` owns zero or more `Vehicle`s and is the owner of a workshop where applicable. `Workshop` has a verification state, location, timezone, services, working-hour and capacity records, technicians, optional pickup settings and areas. `Appointment` joins customer, vehicle, workshop and service with a time interval and state. `PickupRequest` joins customer, vehicle, workshop and optionally a technician, and retains a private address/location. `RepairJob` is created from at most one appointment or pickup request; unique nullable foreign keys prevent duplicate origin jobs. Each repair state change creates a `RepairStatusHistory` record in the same transaction. `Notification` is an in-app, user-scoped event.

UUID primary keys, foreign keys, unique constraints, status enums, decimal prices/distances, UTC timestamps and indexes for discovery, schedules and owner queues are used. Workshop timezone is stored explicitly. Prices use INR as the initial demonstration currency, but each service carries a currency code.

### Scheduling and pickup rules

Slot availability is derived from persisted working hours, service duration, capacity and active appointments. Booking revalidates inside a PostgreSQL transaction after taking a workshop/date advisory lock, so concurrent requests serialize for the relevant schedule. A booking must begin within configured hours and finish before closing; cancellation frees capacity. This first version models capacity as workshop appointment bays per interval; technicians remain separately assignable.

Pickup coverage uses the Haversine formula over configured workshop and customer coordinates, explicitly representing straight-line distance. Optional locality areas add a second coverage check. Public discovery never returns customer pickup coordinates or addresses. Technician assignment rejects overlapping active pickup jobs. Pickup operating hours and enabled pickup types are validated at request time.

### API plan

- `GET /health`
- `POST /api/auth/register/customer`, `POST /api/auth/register/workshop`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET/PATCH /api/profile`; `GET/POST/PATCH/DELETE /api/vehicles`
- `GET /api/workshops`, `GET /api/workshops/:id`, and protected workshop profile/service/hours management routes
- `GET /api/workshops/:id/slots`; `POST /api/appointments`; customer appointment list/detail/cancel/reschedule routes; owner booking list/decision routes
- `GET/POST/PATCH /api/technicians` (owner scoped)
- `GET/PATCH /api/workshop/pickup-settings`; `GET /api/pickups/nearby`; `POST /api/pickups`; customer pickup list/cancel; owner pickup queue/status/assignment routes
- Owner repair queue/detail/assignment/status/check-in routes and customer repair tracking/history routes
- Admin-only user/workshop listing, workshop approve/reject/suspend and summary statistics routes
- `GET /api/notifications` and notification read routes

Every private-resource read is scoped in the database query by the authenticated user or owned workshop; IDs alone never confer access.

### Initial assumptions

- Initial currency is INR, and new demonstration workshops default to `Asia/Kolkata`; owners can configure workshop timezone.
- A pickup address may be entered manually with optional coordinates. No external geocoder, SMS, WhatsApp, payment or live GPS integration is assumed.
- Public workshop search includes approved and active workshops only.
- PostgreSQL is required for application workflows; a local or managed PostgreSQL URL is supplied through environment configuration.

### Folder structure

```text
apps/
  api/src/{middleware,routes,services,validation}/
  web/src/{components,pages,lib}/
packages/database/{prisma,src}/
```

### Roadmap

1. Repository inspection and architecture (this phase).
2. Project setup and API/web health communication.
3. Prisma schema, PostgreSQL migrations, indexes and demo seed.
4. Authentication, sessions, role and resource authorization.
5. Customer profiles, vehicles and workshop discovery.
6. Capacity-safe appointment scheduling and owner booking operations.
7. Pickup settings, coverage, suggestions, assignment and status tracking.
8. Repair check-in, queue and immutable status history.
9. Administration and workshop verification.
10. Responsive interface refinement and in-app notifications.
11. Automated tests against an isolated PostgreSQL database and workflow verification.
12. Setup, API, demo and deployment documentation.

## Current implementation status

The implementation now includes the React/Vite client, Express API, Prisma schema and initial migration, fictional seed, cookie-session authentication, workshop discovery, customer vehicles, capacity-aware appointment APIs, pickup coverage/request/owner workflows, repair queue/status history, administrator verification APIs, dashboards, and notifications. API/web compile and unit tests for timezone, capacity, and distance pass. A live PostgreSQL server is still required to apply the migration, run the seed, and verify integration workflows; PostgreSQL and psql were not available in the inspected environment. Remaining work is integration verification and any defects found against a real database.
