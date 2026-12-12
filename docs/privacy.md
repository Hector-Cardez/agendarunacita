# Privacy

Status: data map and engineering obligations, 4 December 2026. This is not a privacy notice, a contract, or legal advice. Mexican counsel reviews the notice, the roles, and any clinical category before real customer data is collected.

## Law reviewed, and what was not

The Chamber of Deputies PDF of the Ley Federal de Protección de Datos Personales en Posesión de los Particulares was retrieved on 4 December 2026: [LFPDPPP.pdf](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf). Its header says the new law was published in the Diario Oficial de la Federación on 20 March 2025 and that the consolidated text's latest reform was published on 14 November 2025.

The baseline URL on ordenjuridico.gob.mx returned HTTP 500 in this session, so that copy was not compared. The Diario Oficial edition itself was not read line by line. Regulations, LFPC, COFEPRIS advertising rules, and professional-license lookup procedures were not audited.

Points taken from that Chamber PDF for the data map, still subject to counsel:

- Personal data principles include purpose limitation, proportionality, information, and accountability (article 5).
- Sensitive personal data includes data that can reveal present or future health status. The list is illustrative (article 3, fraction VI).
- Sensitive data needs express written consent by autograph, electronic signature, or an authentication mechanism established for that purpose, unless a statutory exception applies (article 8). A marketing checkbox is not that mechanism.
- A privacy notice must identify the controller and address, the data and which of it is sensitive, purposes that need consent, how to limit use, how to exercise ARCO rights, and how notice changes are communicated (article 15). Electronic collection uses a short notice plus a link to the full notice (article 16).
- ARCO requests are answered within 20 days, and a granted request is carried out within 15 days after that answer (article 31). Access is free except reproduction or delivery costs (article 34).
- Cancellation is followed by a blocking period and then deletion, with exceptions, including data a contract still needs and certain health-service records held by a professional under a duty of secrecy (articles 24 and 25).
- Contract-breach records have a 72-month deletion horizon in article 10. That period is not adopted here as a blanket retention rule for ordinary bookings. Counsel maps each purpose to a period.
- Transfers to a third party who is not the processor need notice and a purpose the person accepted (article 35).

Health appointment data is treated as sensitive by design even when the form has no diagnosis field. The name of a specialty or service can be enough.

## Roles are not assumed

A likely split, to be written into contracts rather than code comments:

| Purpose | Likely controller | Platform role |
| --- | --- | --- |
| Account, search, and marketplace operations | The platform company | Controller |
| The business's own clients, schedule, and visit | The business | The platform is a processor if it only stores and transmits on the business's instructions |
| Verification of a professional claim | The platform, for the claim it displays | Controller of the evidence it keeps |
| Transactional email | The sender named in the message | Processor is the email vendor |

The selected business receives the contact and booking details it needs to provide the service. It does not receive other customers, and the customer does not receive the business's private schedule.

## Data map

Collected only when the phase that needs it exists. "Pilot" means the intended MVP. Nothing here is stored yet.

| Data | Why | Who sees it | Sensitive by design | Pilot |
| --- | --- | --- | --- | --- |
| Email or phone, verified | Confirm and manage the booking | The customer, the booked business, the messaging vendor | Contact data; treat with the booking | Yes, one channel |
| Display name | The business knows who is coming | That business and the customer | No | Yes, minimum |
| Chosen service, location, time, price snapshot | Perform the reservation | Customer and that business | Yes when the service reveals health | Yes |
| Cancellation reason | Optional, non-clinical | That business | Must not be a symptom field | Optional later, reviewed |
| Session hash, expiry, revocation | Keep the user signed in | Server only | Credential | Yes |
| Verification code | Prove contact control | Provider and server memory during the check | Secret | Yes, never logged |
| Organization, location, hours, prices | Publish and book | Public only after approval; drafts stay private | Business data | Yes |
| Staff name and working hours | Allocate a resource | The business; public only if the business shows the name | Personal data of the worker | Yes |
| Professional-license evidence | Support a displayed claim | Reviewer and the claimant | Restricted | Only with the verification workflow |
| Audit of admin and booking transitions | Accountability | Security and the tenant, redacted | May reference a booking | Yes |
| Privacy-request file | ARCO tracking | The privacy contact and the subject | Restricted | Yes, before real customer data |
| Marketing preference | Optional messages | The business or platform, separate from the booking | Consent record | Off by default |
| Diagnosis, history, CURP, medication, insurance, identity document | Not required to book | Nobody | Sensitive | No |
| Precise location from the device | Not required to search | Nobody | Can be sensitive | No; city is typed or chosen |
| Analytics or advertising identifiers | Not required | Nobody on booking and account pages | Behavioral | No third-party pixels on those pages |

Customer records are tenant-owned. A global user row stores the identity subject and the minimum profile. It is not a shared CRM of every business the person has visited. Public search indexes approved business fields only.

## Notice and consent

Before the contact form submits, the customer sees a short Spanish notice and a link to the full notice. The record stores the notice version, the time, the purpose, and the channel. Booking processing is separate from marketing. Marketing is off unless the person opts in. Withdrawal of marketing consent does not delete a booking the business still has to honor. Withdrawal of consent to hold the booking is handled as cancellation plus the retention exceptions counsel defines.

No pre-checked marketing box. No dark pattern around the privacy notice.

## Retention, not yet a schedule

Proposed engineering behavior, pending counsel:

- Verification codes: minutes, then delete.
- Sessions: until expiry or revocation, then delete the hash.
- Idempotency responses: a short window set in the threat review.
- Reservations: keep for the booking and the dispute period, then delete or minimize. Do not keep them forever because a soft-delete flag is easier.
- Backups: expire on the host policy. A restore reapplies deletion instructions before the environment is used.
- Logs: opaque ids, no raw contact values, no codes, no tokens. Retention is an open operations choice.
- Unpublished drafts: the business can delete them. Confirmed reservations are not deleted by unpublishing a service.

Article 25 means some records may have to stay for a contract or a legal duty. The software needs an exception path with a reason, not a silent keep-everything rule.

## ARCO workflow to build

The subject verifies their identity, then files access, rectification, cancellation, or opposition. The system stores the request, the deadline, and the outcome. Access returns that person's data. Rectification corrects contact and profile fields and does not rewrite historical price snapshots unless counsel says a field must change. Cancellation deletes or blocks as the law and the active booking require, and tells processors. Opposition stops an optional purpose such as marketing.

The 20-day and 15-day clocks are product requirements once counsel confirms they apply to this controller. They are not yet implemented.

A privacy contact and a person or role who handles requests (article 29) are organizational prerequisites, not just a database table.

## Healthcare boundary

The owner included clinical offices in the pilot on 4 December 2026. That inclusion does not authorize real patient data, a license badge, or a clinical intake form. Before any of those exist:

- Show a claim only with a scope and a date, after a reviewer records evidence. Registro Nacional de Profesionistas lookup is the expected source and was not integrated.
- Do not say the platform verified clinical quality.
- Keep specialty names out of notification previews, logs, and analytics.
- Do not offer telemedicine, intake, prescriptions, or records.
- Publish an emergency notice where counsel says one is required: booking is not emergency care.

A non-clinical service title can still imply private information. The minimization rules apply to every category.

## Children

No self-service accounts for minors in the pilot. Family booking waits for a guardian policy.

## Vendors and transfers

Email, SMS, identity, and hosting vendors are subprocessors once they are chosen. Each needs a processing agreement and a transfer note if data leaves Mexico. Hosting in Mexico is not assumed to be legally required, and it is not assumed to be sufficient. No vendor is contracted by this phase.

## What a later notice must contain

Controller legal name and address, which do not exist in this repository yet. Data listed above. Booking purpose versus optional marketing. Sharing with the selected business and with processors. Retention. ARCO method and the privacy contact. How the notice changes. Whether any transfer is international.

Draft text written before that identity is known would be fiction. It is not included.
