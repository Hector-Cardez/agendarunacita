# Product

Status: proposed baseline, 4 December 2026. Not an implementation, a security certification, or a legal opinion.

AgendarUnaCita is an independently maintainable web product for customers who want to reserve a service without installing an application, and for independent businesses that want one calendar, their own link, and fewer manual messages. The first market is Mexico. Spanish (`es-MX`) is the default interface. English is a translation dictionary, not a second product.

## Users

- A customer or guest who searches, reserves, reschedules, and cancels their own booking.
- A business owner who publishes a location, services, staff or resources, and working hours.
- Staff who see the schedule they need to deliver a service.
- A platform moderator who publishes, unpublishes, and reviews verification claims.

One business owns its operational data. A person may own one business and also be a customer or staff member of another. Marketplace search and the business's own client list are different purposes.

## What the pilot must do

The public directory is a list, filtered by city, category, service, business, available dates, and price range. Profiles that pass moderation have a stable shareable URL. A map is optional and is not required to reserve.

Three booking modes share one reservation lifecycle:

| Mode | What is reserved | Pilot |
| --- | --- | --- |
| Appointment | Exclusive staff, equipment, or room for a service duration | Yes |
| Resource rental | Exclusive court, room, or equipment for a fixed duration | Yes |
| Group session | A pre-created occurrence with a seat count; instructor and room are reserved once for that occurrence | Yes |

A guest can book after a real email or phone verification, when that channel is configured. An account is optional. The customer can see, cancel, and reschedule bookings they own. The business can onboard, set hours and exceptions, take a manual booking, mark completion or no-show, and invite staff with limited roles. The platform can publish or unpublish a business, record a verification decision, and track a privacy request.

The customer pays at the business. The product does not hold funds in the pilot.

## What the pilot does not do

Restaurant tables, overnight stays, ticketed events, arbitrary recurring customer bookings, waitlists, two-way calendar sync, deposits, refunds, subscriptions, marketing campaigns, ratings, native applications, telemedicine, medical records, prescriptions, diagnosis, medical intake, minors booking for themselves, insurance, and invoicing.

Group sessions may be created as individual occurrences. That does not mean a customer can subscribe to an open-ended series.

Healthcare businesses may appear only as appointment inventory. The booking is not medical advice, emergency care, or a clinical record. Professional-license claims need an evidence workflow before they are shown as verified. Counsel reviews healthcare advertising before a clinical category is promoted.

## Language and money

Interface copy lives in dictionaries. The first prompts are short: “¿Qué servicio necesitas?”, “¿Dónde?”, “Ver horarios”, “Agendar cita”, “Mis citas”, “Reprogramar”, “Cancelar cita”. Prices are shown with `es-MX` currency formatting. Stored amounts are integer centavos plus an ISO currency code, normally `MXN`. Each location stores an IANA time zone. Mexico is not a single offset.

## Hypotheses, not findings

These are research hypotheses. No interviews have been done.

- Customers will reserve in a browser.
- Businesses want fewer manual messages and fewer no-shows.
- At the start, a provider values a personal link and a calendar more than marketplace traffic.
- Customers need a trustworthy profile, a visible price, and availability that matches the confirmation.

Proposed pilot research, still unapproved: 12–20 independent businesses in Mérida and Progreso, and 15–25 prospective customers, including clinical offices, salons, veterinary or professional offices, and class or sports providers, with a mix of ages, low-bandwidth users, and disabled users. Consented interviews come before moderated tasks: find a service, choose a time, reserve, reschedule, cancel, publish a service, and block time. Targets to judge later, not results already seen: 90 percent unaided mobile completion, median under 90 seconds excluding verification, first service published in under 10 minutes, and no hidden fee.

## Business model hypothesis

Customers book free of charge. A business subscription later pays for the calendar, staff, and operations. Marketplace acquisition fees and deposits wait until they are labeled and the consumer terms exist. Pricing is not decided. Paid placement is out of scope until it is clearly marked.

## Accepted on 4 December 2026

The owner accepted these choices after reading the Phase 0 notes:

1. First verticals are appointments, hourly resource rental, and group sessions. Clinical offices are in that scope. A license claim is shown only after review, and no real patient data is collected before counsel accepts the notice and the verification workflow.
2. Node.js 26 Active LTS. See the runtime decision. This replaces the baseline's Node.js 24 default.
3. PostgreSQL 18 for local development and CI. The production host is still unchosen.
4. Phase 3 tests Supabase Auth from the server, email codes only, and discards the provider tokens instead of giving them to the browser. That test is not a production sign-off.
5. The interface and `/api/v1` share one public origin when a host is eventually chosen. No host is selected.

The product name AgendarUnaCita remains provisional. The default locale remains `es-MX`, with an English dictionary. Pilot customer data remains contact, selected service, location, and time. Diagnosis, history, CURP, clinical notes, medication, insurance, and identity scans stay out.

## Still open

- Repository license.
- Production host, domain, and whether this working copy should be connected to GitHub.
- A commit of these notes. They are local and uncommitted.
- Legal sign-off, email-vendor contract, and any phone-verification budget.
