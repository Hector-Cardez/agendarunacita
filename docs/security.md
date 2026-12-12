# Security

Status: initial threat model, 4 December 2026. No application exists, so none of these controls have been implemented or tested. This is not an OWASP ASVS assessment, a penetration test, or a certification.

The intended bar is the ASVS 5.0 Level 2 requirements that apply to this kind of application, plus stronger controls for administration and for data that can reveal health information. A requirements-to-tests matrix is Phase 9 work. The API Security Top 10 is the threat checklist for each release, not a claim that coverage already exists.

## Assets

- Reservation times, customer contact details, and the service name. For a clinical business, the service name can reveal health information.
- Business configuration: prices, staff, schedules, and unpublished drafts.
- Sessions, verification codes, idempotency records, and audit history.
- Provider credentials and database roles.
- Moderation evidence for a professional claim.

Public assets are approved business profiles and the published catalog. They must not include customer names, booking URLs, or verification documents.

## Actors

| Actor | May do | Must not do |
| --- | --- | --- |
| Anonymous visitor | Read the published catalog and start verification | See another person's booking or a draft business |
| Verified customer | Manage their own reservations | Read the business's client list |
| Owner | Manage their organization | Act inside another organization or the platform admin |
| Manager | Operate the business within delegated actions | Transfer ownership or grant owner |
| Receptionist | Create and update permitted bookings and the contact fields those bookings need | Change roles or billing |
| Staff | See their own schedule and the minimum detail required to deliver the service | Export the client list |
| Moderator | Publish, unpublish, and record a verification decision | Browse customer records by default |
| Worker | Send a message for a committed event | Decide that a booking exists |

A client-supplied role, organization id, or price is not authority. Nested ids are checked against the caller's membership. A guessable or leaked reservation id returns 404 to everyone except the owner and an authorized member of that organization, and the member's response is limited to their role.

## Trust boundaries

1. Browser to origin. HTTPS, HSTS after the domain is validated, restrictive content security policy, frame ancestors denied, no credentialed wildcard CORS.
2. Origin to API. Session cookie, CSRF control on unsafe browser methods, schema validation, body and pagination limits.
3. API to Postgres. Parameterized SQL, least-privilege role, tenant context set inside the transaction and cleared when the connection returns to the pool.
4. API to identity and notification providers. Allowlisted endpoints, server-side secrets, no user-supplied URL fetch.
5. Worker to providers. Runs after commit, re-reads the booking version before sending, and records delivery attempts.

## Flows

### Public search

Threat: injection in filters, scraping of schedules, and enumeration of private businesses. Response: allowlisted filters, capped pages, published rows only, and rate limits. The public availability endpoint returns bookable instants, not the staff roster or the reason a slot is closed.

### Guest verification

Threat: email or SMS bombing, code guessing, and account enumeration. Response: generic success text, per-IP and per-destination limits, single-use short codes, no code in logs. The pilot enables this only for a configured provider. A missing provider is a configuration error, not a code logged to the console in production.

### Create, reschedule, and cancel

Threat: two customers take one resource, a replay creates two bookings, or a reschedule loses the original. Response: one transaction, exclusion constraint or seat check, idempotency key stored with the request hash, and reschedule that commits both sides or neither. Notification failure does not roll back the booking and does not report success for the message.

### Manual booking and schedule edits

Threat: staff bypass the customer checks or a closure silently destroys confirmed bookings. Response: the same allocator, role checks, and conflict rejection. Past snapshots stay.

### Cross-tenant access

Threat: a member swaps `organization_id` or a nested resource id. Response: service-layer denial and composite foreign keys plus row-level security. Tests must use the runtime role, not the migration role.

### Sessions

Threat: fixation, stolen cookie, CSRF, and a revoked staff member who still has a JWT. Response: new session on login, hashed opaque token, revocation row, `SameSite=Lax` on a single origin, and no application JWT as the session. The MyGourmeto 30-day JWT is the pattern to avoid.

### Moderation and support

Threat: a support user opens every customer record, or a business displays a false license. Response: separate permissions, audited decisions, evidence stored with restricted access, and no blanket "safe" badge. Break-glass access is off. Impersonation is not a feature.

### Privacy requests

Threat: an unverified person downloads a customer's data, or a deletion leaves a copy in logs or backups. Response: verify the subject, track the deadline, export only that subject's data, and reapply deletions after a restore. Logs store opaque ids.

### Supply and hosting

Threat: a malicious dependency, a secret in git, or a source map with credentials. Response: lockfile, `npm ci`, advisory review, secret scanning, and no service key in a `VITE_` variable. Phase 1 is the first time those checks can run.

## Abuse cases to turn into release tests

These are specified outcomes. They have not been executed.

| Threat | Expected result |
| --- | --- |
| Guess another booking id | No disclosure and no change |
| Swap organization or nested resource id | Denied in the service and in the database |
| Send an owner role or a lower price | Ignored or rejected; server values win |
| Two requests, one resource and time | One commit, one 409 |
| Group requests beyond capacity | No oversell |
| Same idempotency key | One reservation and one logical notification |
| Revoked or cross-site session | No state change |
| OTP guessing or message spam | Throttled, generic response, audited |
| Hostile search or URL | Rejected or encoded; no fetch of user URLs |
| Database or provider down | Rollback or durable retry; no phantom confirmation |
| Support user opens a customer file | Denied without an approved scoped workflow |
| Fake verification claim | Not shown as verified |

## Open security choices

- Identity provider and MFA method, after Phase 3.
- Email and SMS vendors, after Phase 8.
- Whether local development uses HTTPS so the `__Host-` cookie prefix can be literal.
- Log retention period and who can read production logs.
- Independent review scope for Phase 9.

No production secret was read or written for this document. Listaca's local `.env` was left unopened.
