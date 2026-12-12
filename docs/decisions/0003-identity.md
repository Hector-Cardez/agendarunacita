# Identity

Date: 4 December 2026
Status: accepted on 4 December 2026 as the Phase 3 test plan. The owner chose Supabase Auth, exercised from the server, with email codes only. Production sign-off still requires that test to pass.

## Context

Guests must prove control of an email address or a phone number before a booking is confirmed. Owners and staff need a revocable session. The baseline forbids homemade password or OTP cryptography and forbids long-lived tokens in `localStorage`.

MyGourmeto verified a Google ID token and then issued its own JWT for up to 30 days. That session cannot be revoked by deleting a row, and Google-only login excludes a guest who does not have Google. Listaca had no customer identity. Its admin token lived in `localStorage`.

Supabase Auth, documented through 1 December 2026, can send an email OTP or magic link, and a phone OTP through MessageBird, Twilio, Vonage, or TextLocal. WhatsApp as an OTP channel is documented only for Twilio and Twilio Verify. The documented browser flow returns an access token and a refresh token to the client. That is not the session model this product wants. Supabase also documents custom OIDC providers. Phone OTP can be bypassed in development with fixed test numbers, which must never be enabled in production.

Other maintained options are Auth0, Clerk, Amazon Cognito, and a dedicated OIDC product such as Keycloak. They were not trial-integrated. Cost, Mexican phone delivery, and a server-side code exchange remain unknown for each.

Staff and owner accounts need MFA before production. Platform administration needs phishing-resistant MFA where the provider supports it. Those controls are not configured.

## Decision

The browser never holds the identity provider's access token or refresh token. The server starts verification, checks the provider's result, maps the stable subject to a local user, and sets an opaque session cookie.

Cookie name `__Host-session`. Attributes: `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Domain`. The token stored in the database is a hash. Logout, suspension, and security events revoke the row. Local development uses a separate policy and does not reuse the production cookie name's host rules carelessly; the `__Host-` prefix requires Secure and Path `/`, so local HTTPS or a documented dev exception is part of Phase 3.

Supabase Auth is the first provider to test, and only through a server adapter:

- Email OTP is the pilot channel.
- Phone OTP stays off until a provider, a budget, and a sandbox test exist.
- Test phone numbers and fixed codes are forbidden outside the test project.
- After a successful provider check, the server creates the local session and does not send the provider tokens to the browser.

If that server-side exchange cannot be done without a browser session, Supabase Auth is not accepted and the next candidate is a provider with a documented authorization-code plus PKCE flow (Auth0 is the likely second test). The choice is not made by installing the SDK in Phase 1.

Guest verification is a short-lived, single-purpose session. It is rate-limited and returns a generic response. Verification codes are not logged.

## Consequences

Phase 3 cannot pass on a fake adapter. A named test adapter may exist in the test environment only. Production configuration fails closed when the provider is missing. MFA remains an open production gate even after email OTP works.

Linking two identities requires an explicit verified step. The same email address does not silently merge accounts.

## Rejected

- Google as the only identity provider.
- A JWT minted by this application as the session.
- Password tables and custom OTP hashing.
- `localStorage` for either the admin token or the customer session.
- Treating a verified phone number as a professional license.
