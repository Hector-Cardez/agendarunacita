# Relational database

Date: 4 December 2026
Status: accepted on 4 December 2026 for development and CI. The owner chose PostgreSQL 18. The production host is still unchosen.

## Context

Reservations need transactions, foreign keys, and a constraint that two active uses of the same resource cannot overlap. The reference projects used Supabase Postgres behind a service-role key (Listaca) and MongoDB (MyGourmeto). Neither had an exclusion constraint or ordered migrations.

PostgreSQL's versioning page, retrieved 4 December 2026, lists PostgreSQL 18 as supported (first release 25 September 2025, final release 14 November 2030, current minor 18.7) and PostgreSQL 17 as supported through 8 November 2029. PostgreSQL 19.0 was released 19 November 2026. `btree_gist` ships in the PostgreSQL 18 contrib modules and is the extension the overlap constraint needs.

Managed candidates named in the baseline are Supabase Postgres and Railway Postgres. Neither project's current hosted version was queried. The browser must not receive a database credential or a service-role key. Supabase Data API exposure of tables is rejected.

## Decision

Use PostgreSQL as the only application database. Develop and test against PostgreSQL 18, pinned by major and minor in Compose and CI during Phase 1. PostgreSQL 17 is an acceptable production fallback if the selected host does not offer 18. PostgreSQL 19 is not the pilot baseline.

Model tenant data with `organization_id`, composite foreign keys, and explicit SQL. Do not use an ORM. Migrations are ordered SQL files applied by one maintained runner. The runner is chosen in Phase 2 after a maintenance check. `node-pg-migrate` is the leading candidate because the migration files stay SQL. `dbmate` and `graphile-migrate` are the alternatives. A hand-rolled migrator is rejected.

Enable `btree_gist`. Enforce active allocation overlap with a GiST exclusion constraint, as specified in the baseline. Add row-level security as defense in depth, and still filter by tenant in repositories. Use a runtime role that cannot bypass RLS, and a separate role for migrations.

Money is `bigint` minor units plus a currency code. Timestamps are `timestamptz`. Location time zones are IANA names.

## Consequences

Phase 2 is blocked until Docker can run the pinned PostgreSQL 18 image and the migration role is distinct from the application role. Choosing Supabase as the host does not mean using its client libraries in the browser. Production backups, point-in-time recovery, and a restore drill are Phase 9 work, not assumptions.

## Rejected

- MongoDB. The overlap rule and tenant foreign keys are database invariants, not application conventions.
- One shared service-role connection. Listaca's RLS did not protect the tables the server could read.
- PostgreSQL 19 for the first release. It is only weeks old relative to this baseline.
- A document column for arbitrary booking rules. Known modes get explicit columns and strategies.
