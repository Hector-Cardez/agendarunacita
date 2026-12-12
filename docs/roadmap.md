# Implementation roadmap

Each phase is a separate work order. Phase 0 is the current order. Do not start the next phase in the same change, and do not push or deploy without an explicit request.

## Phase 0 — audit and architecture

Status: documentation written on 4 December 2026. The owner accepted the runtime, database, clinical scope, identity test, and single-origin choices the same day.

Done in this phase:

- Inspected the empty public repository and this empty local git history.
- Inspected local Listaca and MyGourmeto copies without reading secrets.
- Reviewed eight public products and the official sources cited in the decision records.
- Wrote the product, market, architecture, security, privacy, and decision documents.

Not done, because this phase forbids it:

- Application source, dependencies, Compose, CI, and a remote.

Gate: pass for the written baseline, with these limits.

Accepted:

- Scope in `docs/product.md`, including clinical offices as appointments.
- Node.js 26 and PostgreSQL 18 for the future development environment.
- Supabase Auth as the first server-side email test, not as a production certification.
- One public origin. No vendor, domain, or deployment.
- `es-MX` first, English by dictionary, and the data minimization in `docs/privacy.md`.
- Provisional brand name.

Still required before later gates, not before Phase 1 source exists:

- A request to start Phase 1, and a separate request to commit or push.
- Counsel and a verification workflow before any real patient or license claim.
- A passing provider test before Phase 3 is signed off.
- A host decision before any deployment.

## Phase 1 — repository foundation

Workspaces, Vite React client, Express factory, Compose PostgreSQL, environment validation, lint, format, CI, request ids, error middleware, and health checks. A minimal home page and a health response only.

Gate: a clean checkout installs, starts, tests, and builds. No secrets and no fake product features.

## Phase 2 — database and tenancy

Migrations for users, organizations, memberships, locations, categories, services, and resources. Runtime role, row-level security, and a public projection. Two tenants cannot read each other. Invalid foreign keys fail.

## Phase 3 — identity and access

Real provider in development. Verification, sessions, CSRF, limits, roles, invitations, and tests for escalation and cross-tenant access. No production sign-off if the provider is a stub. MFA stays documented as a production gate.

## Phase 4 — business setup and discovery

Onboarding, catalog, publish moderation, and public list, search, and profile. Spanish interface and an accessibility baseline. Two sample businesses stay isolated. Private customer data is not on the public page.

## Phase 5 — scheduling engine

Rules, exceptions, slots, exclusion constraints, group capacity, and concurrency tests against PostgreSQL. No customer screens required to pass the gate. The browser is not the conflict authority.

## Phase 6 — reservation lifecycle and customer journey

Verified booking, snapshots, idempotency, cancel, reschedule, and the mobile path from search to confirmation. Manual business booking uses the same service. No payments.

## Phase 7 — business calendar and operations

Role-filtered calendar, attendance, time blocking, and policies. Each role can do its tasks and cannot do the next role's tasks.

## Phase 8 — notifications and administration

Outbox worker, real sandbox email, neutral templates, moderation, verification review, and privacy-request handling. Staff and admin MFA. No sensitive text in the message preview.

## Phase 9 — release hardening and pilot

ASVS matrix, authorized testing, accessibility, load, backup restore, staging, legal review, and the usability study. Pilot traffic waits for a separate approval. No test adapter and no dummy customers in production.

## Phase 10 — expansion

Deposits, hosted payments, WhatsApp, calendar sync, maps, reviews, waitlists, restaurants, and overnight inventory. One module per approval, each with its own decision, threat model, and migration. None of these are implied by the pilot schema.

## Rollback of Phase 0

Delete the uncommitted `docs/` and `README.md` files. There is no migration, dependency, or remote change to undo.
