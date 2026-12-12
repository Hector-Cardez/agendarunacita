# Public origin

Date: 4 December 2026
Status: accepted on 4 December 2026. The owner chose one public origin. No host has been created.

## Context

Listaca's README deploys one process for HTML and `/api`, so the browser calls relative URLs. MyGourmeto's `vercel.json` rewrites browser `/api` and `/auth` to `https://api.mygourmeto.com`, and the API sets a parent-domain cookie with `SameSite=None` so the Vercel origin can send it.

A split origin complicates cookies, CORS, CSRF, content security policy, and deployment order. The baseline allows Vercel for the web app and Railway for the API only if those behaviors are verified. It prefers one origin when that is simpler.

No production project, domain, or TLS certificate exists for this product. Creating one is out of Phase 0.

## Decision

Serve the web assets and `/api/v1` on one public origin. The session cookie does not set `Domain` and does not use `SameSite=None`. Credentialed CORS is not a wildcard. Prefer a host that can route both the static build and the API, the way the Listaca deployment did, until a measured limit forces a split.

The client and the server remain separate packages and separate build steps. Same origin is a deployment choice, not a reason to collapse the source tree.

Do not point this repository at a host, and do not add the GitHub remote from this working copy, until the owner asks. Staging and production get separate projects, databases, identity projects, and secrets.

## Consequences

Phase 1 runs the client, API, and database on the developer machine only. A later deployment ADR names the vendor after a trial of routing, cookie flags, request size, logs, health checks, and rollback. If a split is ever required, the cookie and CSRF design is revisited before the split ships.

## Rejected

- Starting on Vercel plus a second API host. MyGourmeto already showed the cookie and CORS cost.
- Browser access to Postgres or to a service-role key, including through a hosted data API.
- Publishing the empty GitHub repository's first commit as part of this phase. The local notes are uncommitted until the owner asks.
