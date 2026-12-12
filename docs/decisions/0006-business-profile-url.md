# Business profile URL

Date: 4 December 2026
Status: accepted for the local preview

## Context

The owner asked for each business to live at `/{negocio}` and for its editor to live at `/{negocio}/admin`. The editor must change color, images, and WhatsApp on that page. Calendar login and automations must be visible without pretending that a provider is connected.

## Decision

The web addresses are `/{slug}` and `/{slug}/admin`. The slug is the business name in lowercase, without accents. The API remains `/api/v1/organizations/{slug}`.

Saved profile fields are name, city, description, accent color, WhatsApp number, images, and mail preferences. Images are re-encoded and location metadata is dropped. WhatsApp becomes a `wa.me` link for a 10-digit Mexican mobile number. It does not send messages.

Signing in to Google or Microsoft still returns `calendar_provider_not_configured`. A business can instead paste an `https` iCal link. The server reads that file once, keeps the secret address out of the browser response, and shows the next times. It does not write events back. Mail preferences can be saved, and the response always says delivery is `not_configured`.

Until PostgreSQL and accounts exist, these rows are stored in `server/var` on the local machine. That directory is not committed. Anyone who can open this local server can edit a business.

## Consequences

`npm test` covers the slug, color, WhatsApp, image isolation, metadata removal, calendar refusal, and unsent mail preference. A real identity check has to wrap these routes before they are exposed beyond the local machine.
