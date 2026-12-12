# Booking modes

Date: 4 December 2026
Status: accepted on 4 December 2026 with the product scope. Clinical offices use `appointment` and do not add a medical-record mode.

## Context

The product has to book a consultation, a haircut, an hourly court, and a class without becoming a restaurant or hotel system, and without a rules language. Competitors split these cases differently: Calendly is a link on top of an external calendar, OpenTable allocates party size against a restaurant inventory, Fresha and Booksy mix staff, resources, and group capacity inside salon software.

A universal attribute schema would hide the constraints that prevent double booking. A separate table per vertical would duplicate the lifecycle.

## Decision

One `reservations` lifecycle. Three strategies in the pilot:

| Mode | Allocation | Inventory rule |
| --- | --- | --- |
| `appointment` | One or more exclusive resources for the service duration plus buffers | GiST exclusion on active `reservation_allocations` |
| `resource_rental` | Exclusive resource for a chosen fixed duration | Same exclusion constraint |
| `group_session` | Staff and room reserved once when the occurrence is created | Participants consume `reserved_seats`, not another exclusive range |

`party_size` on an appointment is the size the service allows, not a table combination. Group booking names an occurrence id and a seat count. The two payloads are mutually exclusive.

Restaurant turns, overnight dates, and ticketed sections are not tables and not strategies in the pilot. Adding one requires its own decision, migration review, and tests.

Confirmed bookings are created in one transaction after contact verification. Holds are unspecified in the API until a payment or multi-step confirm exists. Reschedule is a command that swaps allocations atomically. Completion and no-show are explicit staff actions, not the passage of time.

Cancellation policy, duration, and price are copied onto the reservation. Later edits to the service do not rewrite that snapshot.

## Consequences

Phase 5 has to prove the exclusion constraint and the seat update under concurrency before the customer interface is trusted. The customer interface in Phase 6 calls that use case. A calendar widget that disables times only in the browser is not the control.

Group occurrences are materialized rows. A weekly class is a set of occurrences created by the business, not a customer recurrence rule.

## Rejected

- One booking table per vertical.
- An entity-attribute-value rules engine.
- External calendar events as the only busy data.
- Automatic completion when the end time passes.
- Exposing hold, waitlist, deposit, or sync endpoints before those designs exist.
