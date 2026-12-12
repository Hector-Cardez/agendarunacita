# Market notes

Desk research on 4 December 2026. Figures and prices are what the cited public pages showed that day. They are not a willingness-to-pay study, and no reservation was created on any of these products.

INEGI motivates a phone-first layout. It does not show that a business will pay for scheduling software.

## Connectivity

Source: INEGI, ENDUTIH 2025 press bulletin, 16 June 2026, [ENDUTIH_25_RR.pdf](https://inegi.org.mx/contenidos/saladeprensa/boletines/2026/endutih/ENDUTIH_25_RR.pdf) and the companion bulletin [ENDUTIH_25](https://www.inegi.org.mx/contenidos/saladeprensa/boletines/2026/endutih/ENDUTIH_25.pdf).

- 86.1 percent of people aged six and older used the internet (104.9 million). Urban 88.9 percent, rural 75.2 percent.
- 78.3 percent of households had internet (31.1 million).
- 84.6 percent of people aged six and older used a cell phone. 38.1 percent used a computer (desktop, laptop, or tablet).

The engineering baseline quoted ENDUTIH 2024 cell-phone use of 81.7 percent and computer use of 36.6 percent. Those 2024 press pages were not re-read in this pass. The 2025 bulletin is the figure used for design. The rural gap and the low computer share are the practical consequences: the first screen is 320 CSS pixels, the flow must work on a phone, and location permission is never required.

Yucatán household-internet rate was not pulled from the state table in this pass. The national rural figure is enough to reject a desktop-only pilot.

## How the eight products were reviewed

Public marketing, help, pricing, or terms pages were retrieved. Flows were not completed, so a step count from a help article is an advertised flow. Vendor claims of "real availability" or "no double booking" were not tested.

| Product | URL reviewed | Date | What was actually opened |
| --- | --- | --- | --- |
| Doctoralia | [Help: reservar una visita](https://help.docplanner.com/101/doc/guia-paso-a-paso-para-reservar-una-visita-en-doctoralia), [home](https://www.doctoralia.com.mx/) | 4 Dec 2026 | Help article and home-page extracts. No booking. |
| AgendaPro | [Planes](https://agendapro.com/mx/planes), [cómo agrego una reserva](https://ayuda.agendapro.com/es/articles/6492920-como-agrego-una-reserva), [reservas online](https://agendapro.com/mx/reservas-online) | 4 Dec 2026 | Pricing and help extracts. Help article dated 21 July 2026. No account. |
| Booksy | [Funciones](https://biz.booksy.com/es-mx/funciones), [precios](https://biz.booksy.com/es-mx/precios), [biz home](https://biz.booksy.com/es-mx), [customer help](https://help.booksy.com/hc/es-us/articles/21615958266770--C%C3%B3mo-puedo-reservar-una-cita) | 4 Dec 2026 | Business pricing and feature pages. Customer steps are from the US Spanish help article, not a Mexico booking. |
| Fresha | [es-MX pricing](https://www.fresha.com/es-MX/pricing), [es-MX features](https://www.fresha.com/es-MX/for-business/features) | 4 Dec 2026 | Pricing page fetched directly. Amounts rendered in US dollars from this network. |
| Booky | [booky.com.mx](https://booky.com.mx/) | 4 Dec 2026 | Home page fetched directly. Peso amounts were not in the extracted text. |
| Tomacitas | [home](https://tomacitas.com/), [comparativa](https://tomacitas.com/comparativa), [términos](https://tomacitas.com/terminos) | 4 Dec 2026 | Marketing, comparison, and terms extracts. |
| Calendly | [pricing](https://calendly.com/pricing), [scheduling](https://calendly.com/scheduling) | 4 Dec 2026 | Pricing and product pages. Not a Mexico-specific site. |
| OpenTable | [opentable.com.mx](https://www.opentable.com.mx/), [terms](https://www.opentable.com.mx/c/legal/terms-and-conditions/), [no-show help](https://help.opentable.com/s/article/What-is-your-no-show-policy-1505261059461?language=es_MX) | 4 Dec 2026 | Home extract, terms, and cancellation help. No reservation. |

## Doctoralia

Advertised customer path on the web: specialty or condition, city, profile, office, date and time, service, insurer if any, first visit or not, contact details, a short reason for the visit, privacy acceptance, then continue. The home page says search and booking are free for patients and that the company does not diagnose. The help center says cancellation and refund rules for online visits vary by professional and are shown on the profile or in the confirmation. The Android listing, updated 24 November 2026, also advertises map search, insurance filters, reminders, and messaging.

Design implications:

- Category plus city, then a profile, is a proven directory shape. Keep the list usable without a map.
- A reason-for-visit field and an insurer field collect health-related and financial data. They are out of the pilot.
- Cancellation terms have to be visible before confirm, and the confirmation has to repeat them.
- Telemedicine is a different product. Do not add it under "online booking".

## AgendaPro

Published monthly prices, plus IVA: Individual $299 MXN (1 professional), Básico $550 MXN, Premium $1,500 MXN, Pro $4,500 MXN. The page also lists a payment terminal at $250 MXN plus IVA per month or $2,500 MXN plus IVA, with a stated card rate. Advertised functions include an online agenda, a booking site, reminders, online payment, and, on higher plans, patient files, inventory, and an API. The manual-booking help article is calendar-first: pick the professional and time, then the client and the service. The marketing page describes the customer path as service, professional, date and time, contact confirmation, then an automatic confirmation, with WhatsApp, email, or SMS reminders.

Design implications:

- A solo plan and a team plan are how this market prices staff. Our price is still undecided, but the data model needs a one-person business on day one.
- Patient files and marketing are not pilot scope, even though competitors bundle them.
- The business calendar is the staff's primary tool. The customer path should still be service, then time, not a copy of the staff calendar.

## Booksy

The Mexico business pricing page says one subscription from $499 per month plus taxes, and $100 per month plus taxes for each additional user. It says booking fees are not charged and that a 14-day trial does not require a card. The feature page advertises 24/7 booking, service photos, buffers, processing time, parallel clients, resources, waitlists, forms, family booking, and a marketplace that can be hidden while a direct link still works. The customer help article says: find a provider, choose a service, date, and time, then confirm. Some businesses require prepayment or a card, and the cancellation fee is the business's policy.

A Tomacitas comparison page lists Booksy at $429 MXN per month. Booksy's own page says from $499 plus tax. Use Booksy's page. Boost commission was described on Tomacitas's comparison and on third-party pages; it was not confirmed on the Booksy pricing extract read here, so it is not treated as observed.

Design implications:

- Own link and marketplace visibility are separate switches. Publishing a profile and being searchable are different states.
- Buffer and processing time matter, but the pilot models buffer inside the occupied range. Processing time that frees the resource early can wait.
- "Parallel clients" is seat capacity, not a second exclusive allocation.
- Card holds and waitlists are later.

## Fresha

The `es-MX` pricing page fetched on 4 December 2026 showed US dollars: $19.95 per month for one bookable person, and $14.95 per bookable team member per month, with a 7-day trial. Direct booking links and Facebook or Instagram booking were labeled free. New marketplace clients were listed at a one-time 20 percent commission with a $6 minimum. Returning clients were labeled free. Online card payments were listed at 2.79 percent plus $0.20. The page also advertises waitlists, resources, group reservations, forms, deposits, and no-show charges. It displays HIPAA, ISO, and GDPR badges. HIPAA is United States health-privacy law and is not evidence of Mexican compliance.

A third-party note dated 22 October 2026 reported that the same country URL had rendered different currencies on 20 September 2026. The amounts above are what this fetch returned. They are not a confirmed Mexican quote.

Design implications:

- A global pricing page can change currency with the viewer. Our prices, when they exist, must say MXN and whether IVA is included.
- Charging the business for a new marketplace customer is a different model from charging for software. Do not imply either model is chosen.
- Deposits are a common no-show control and are explicitly later, after payments are designed.
- Resource assignment is a real salon need and is in the pilot. Forms and patch tests are not.

## Booky

The home page is in Spanish and aimed at service businesses. It shows a sample barber flow: no account, choose a service and duration, then a local time, then a confirmation. It says clients use a link or QR code, the business calendar updates, email reminders are sent, and the client can reschedule or cancel from the appointment link within the business's policy. Setup is described as profile, share the link, receive reservations. The page says the price is fixed by how many people serve customers, VAT included, with 30 days of full use, no card, and no per-reservation commission. The fetched text did not include the peso amounts, so no Booky price is recorded.

Design implications:

- Guest booking, service then time, local time zone, and a management link are the pilot's customer path.
- A suggested catalog by trade can shorten setup, as long as the suggestions are editable and not fake live inventory.
- Email-only reminders match the pilot if SMS and WhatsApp are not configured.

## Tomacitas

The home page lists $250 MXN per month or $2,500 MXN per year, a two-week trial without a card, and another two weeks if a payment method is added. It says clients book from a public page without an account, and that appointment payments go to the business's Mercado Pago or Stripe account. The comparison page says multi-staff calendars and reviews are on the roadmap, and that Google Calendar sync is two-way into a dedicated calendar. The terms say Tomacitas is not the provider of the booked service and that a configurable platform commission on Stripe Connect may apply when enabled. That last sentence is narrower than the home page's "no commission" wording.

Design implications:

- Guest checkout is the local expectation. An account must not be required to book.
- A competitor can launch without staff columns. Our pilot still includes staff, so a one-person business must be able to publish without inviting anyone.
- Two-way calendar sync is their source of convenience and our deferred integration. Our database remains the confirmation.
- Marketing text and contract text can disagree. Our public price and our terms have to be the same statement.

## Calendly

The pricing page, shown as yearly billing, lists a free plan with one event type, Standard at $10 per seat per month, Teams at $16 per seat per month, and Enterprise from $15,000 per year. Invitees do not need a seat. The product page tells the host to connect Google or Microsoft calendars so only free times are offered, then share a link. Paid plans can charge through Stripe or PayPal before the meeting is confirmed. The help center describes name and email as required, optional guests, and custom questions.

Design implications:

- A personal link and a short guest form are the right weight for a solo professional.
- Connected calendars are an input, not the authority. A confirmation is a row in our database.
- Custom questions are how health intake would sneak in. The pilot form does not have a free-text clinical field.
- Per-seat USD pricing is a reference point only.

## OpenTable

The Mexico home page describes search by date, time, and place, then filters such as outdoor seating, price, and dietary needs. The terms say OpenTable reads availability from the restaurant's reservation system, confirms by email or another digital channel, and expects cancellation at least 30 minutes ahead. Some restaurants require 24 or 48 hours and may require a card. OpenTable says it is not responsible for the restaurant's cancellation text. Four no-shows in twelve months can disable an account. Waitlist is a separate service in the terms.

Design implications:

- Party size, table combinations, turn time, and card holds are a different allocator. They stay out of the pilot so the appointment constraint stays simple.
- Searching by date and time is useful later. The pilot searches the directory first and shows availability on the business.
- The diner and the restaurant can disagree about a no-show. Status changes need an actor and an audit event.
- Cancellation copy must be the business's policy, stored on the reservation, not a platform slogan.

## Cross-cutting choices for the pilot

- Mobile web, no install, no login wall on the directory.
- Shareable business link distinct from marketplace listing.
- Service, then location, then time. Staff preference is optional.
- Price, duration, and cancellation terms before contact details.
- Email verification first. Phone and WhatsApp only with a configured provider.
- Pay at the business. No deposit and no platform fee at booking.
- One-person setup must be short. Team, resources, and seats must still be possible.
- Do not copy visual design, badges, or clinical-intake fields.

## Not established

No price was chosen. No competitor flow was completed. No accessibility audit of these sites was done. No Mexican consumer-law or advertising review was done. Fresha's dollar amounts may not be the price a Mexican business would be quoted.
