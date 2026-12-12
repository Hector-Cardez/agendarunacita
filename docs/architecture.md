# Architecture

Status: accepted baseline, 4 December 2026. No application code exists. The owner accepted Node.js 26, PostgreSQL 18 for development and CI, a server-side Supabase Auth email test, and one public origin. Later phases still have to prove each control. The production host is not chosen.

## System

One modular server and one web client share a PostgreSQL database. A separate worker process uses the same server modules for jobs. The browser talks to one public origin. There are no microservices, no Kubernetes cluster, and no external queue in the pilot.

```
Browser
  -> HTTPS origin
    -> web assets
    -> /api/v1  Express
         -> private PostgreSQL
Worker
  -> same private PostgreSQL
  -> notification provider, when configured
Identity provider
  -> server adapter only
```

The client renders Spanish by default and calls the API. It does not decide price, tenant, or availability. The server validates input, checks the caller's membership, and writes through repositories. PostgreSQL enforces tenant foreign keys and exclusive time ranges. The worker sends messages after commit and can retry. A failed message does not undo a committed reservation.

## Repository layout

Create a directory only when a phase needs it. The intended layout is the one in the engineering baseline: `client/`, `server/`, `packages/contracts/`, `tests/e2e/`, `docs/`, and `scripts/`. A feature module may contain routes, a controller, a service, a repository, and a schema. A trivial module does not need all of those files.

Shared `packages/contracts` may hold browser-safe validation and public enums. It must not import the server or read secrets. The client must not contain a second availability engine.

## Request path

`server.js` starts and stops the process. `app.js` builds Express and does not listen. Middleware adds a request id, structured logs, security headers, a body limit, and problem responses. Controllers translate HTTP. Services authorize and apply use cases. Repositories run parameterized SQL. Pure functions calculate slots, money display is not a server concern, and time rules live in one tested module.

Errors use RFC 9457 `application/problem+json` with a stable `code`. Production responses omit stack traces. Unknown writable fields are rejected. Cross-tenant objects return 404.

## Tenancy

`organization_id` is on every tenant-owned row. Foreign keys to tenant rows include that column, so a service from organization A cannot be attached to a location from organization B. Public discovery uses a narrow projection of approved fields, not a bypass of tenant checks. The runtime database role is not the owner of the tables and does not bypass row-level security. Missing tenant context fails closed.

## Scheduling

Availability responses are advisory. Confirmation is a transaction:

1. Resolve the caller, the verified contact, the location, the service, the duration, and the candidate resources from server data.
2. Lock the relevant rows in a stable order.
3. Reject overlaps with a `btree_gist` exclusion constraint on active allocations. Occupied ranges are half-open and include buffers.
4. For a group occurrence, lock that row and increment reserved seats only when capacity remains.
5. Insert the reservation, the allocation or seat booking, the audit event, the idempotency result, and the outbox event in the same transaction.

The pilot creates a confirmed reservation directly after verification. Hold endpoints are not exposed. Reschedule replaces allocations in one transaction or leaves the original booking unchanged. Rule edits that would invalidate a confirmed booking are rejected or sent through an explicit resolution flow.

Times are stored in UTC. Each location has an IANA zone. Local wall-clock rules use that zone. Ambiguous or invalid local times are rejected. Mexico's zones are Centro, Pacífico, Noroeste, and Sureste, and seasonal time applies only on the northern border defined by the Ley de los Husos Horarios (DOF 28 October 2022, reform 29 November 2022). Mérida is not Cancún, and neither is Tijuana. The implementation uses a maintained zone library and does not hardcode UTC−6.

## API

Implemented routes are documented in `docs/api/openapi.yaml` when they exist. That file is not created in Phase 0, because there are no operations to publish. The baseline's route list is a backlog, not a contract.

Mutations that create, reschedule, or cancel a reservation require an `Idempotency-Key`. The server derives price, organization, duration, and the customer. Group booking and appointment booking use mutually exclusive fields.

## Client

React, Vite, React Router, and TanStack Query. Forms use a schema where the payload is non-trivial. Accessible semantic HTML and CSS Modules. No second copy of server state in another store. Locale files: `es-MX.json` and `en.json`. No hardcoded interface sentences in components.

Public pages can be a client-rendered Vite app until marketplace launch. Whether public profiles need prerendering is an open choice before a public directory is marketed, not before the private calendar exists.

## Operations shape

npm workspaces and one lockfile. Docker Compose runs PostgreSQL locally. GitHub Actions runs install, lint, tests, migrations, and the client build once those exist. Staging and production are separate accounts and separate databases. Secrets stay in the host environment. `VITE_` variables must not contain service credentials.

Health routes are minimal. Liveness does not report dependency details. Readiness can check the database and is not a public diagnostic.

## What this document does not choose

The commercial host, the exact npm versions, the identity vendor's production project, the SMS vendor, the email vendor, the license, and the brand lockup. Those stay open on purpose. Phase 1 pins runtime and library versions after a lockfile audit. Phase 3 tests the identity provider. Phase 8 tests a real email sandbox.

## Decisions

- [Runtime and language](decisions/0001-runtime.md)
- [Relational database](decisions/0002-relational-database.md)
- [Identity](decisions/0003-identity.md)
- [Public origin](decisions/0004-public-origin.md)
- [Booking modes](decisions/0005-booking-modes.md)
- [Business profile URL](decisions/0006-business-profile-url.md)
