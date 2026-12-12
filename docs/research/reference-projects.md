# Reference projects

Inspected read-only on 4 December 2026. No secrets, production rows, or source were copied. Local `.env` files were not opened.

The live sites `https://listaca.com` and `https://www.mygourmeto.com` were not browsed in this pass. Conclusions below come from local source, manifests, and one public GitHub metadata check.

## Listaca

| Item | Observation |
| --- | --- |
| Path | `/Users/hector_cardez/Documents/COPY LISTACA` |
| Git | This copy is not a git repository. `Archive.zip` is present and was not opened. |
| Manifest | `package.json` name `listaca`, CommonJS, `node >= 20`, script `start` only. Dependencies: `@supabase/supabase-js` 2.x, `cors`, `dotenv`, `express` 4.x, `mercadopago` 2.x, `multer`, `sharp`. |
| Shape | Static HTML, CSS, and JavaScript, plus one Express process. README states there is no build step. `js/app.js` is 2,564 lines. |
| Routes | Hash router `#/`, `#/casa/:id`, `#/publicar`, `#/editar/:token`. API mounted from `server/routes/listings.js`, `server/lib/pay.js`, and `server/lib/admin.js`. |
| Data | Supabase Postgres tables `listings`, `payments`, `ads`, `admin_events`, `coupons` in `db/schema.sql`. Public directory is approved and paid listings. RLS is enabled with no policies. The server uses the service-role key and therefore bypasses RLS. |
| Identity | No customer accounts. Host edit uses a token. The admin panel stores its token in `localStorage`. |
| Other behavior | WhatsApp contact, optional iCal busy days, Mercado Pago for listing and banner fees, Spanish and English copy files, legal pages, service worker. |
| Deploy notes in README | One Railway service, same origin for site and API, domain described as `listaca.ca`. Not re-verified against the live host. |
| Tests | No project test files found. |

Problems worth remembering:

- A single large browser script will not stay understandable once booking rules exist.
- The service-role key as the only data path makes RLS decorative.
- An admin credential in `localStorage` is not an acceptable session.
- `server/lib/calendar.js` fetches a host-supplied `http` or `https` URL and follows redirects. User-supplied URLs must not be fetched that way.
- Prices use `numeric`, and listing ids are generated in application code. The new product uses integer centavos and database-generated UUIDs.
- Schema changes are an idempotent SQL file, not an ordered migration history.
- Sample data and a fake payment path exist for offline clicks. Production configuration for the new product must fail closed instead.
- Same-origin hosting is the part to reuse.

Listaca is a classifieds directory, not a reservation system. Reuse the direct business relationship, the public profile, local language, and calendar interoperability. Do not reuse its payment, token, or database-access patterns.

## MyGourmeto

| Item | Observation |
| --- | --- |
| Path | `/Users/hector_cardez/Documents/RESTAURANT_APP` |
| Identity of the copy | README title is `restaurant_app`. Database name in `server/db.js` is `My_Gorumeto_Database`. Production cookie domain in source is `.mygourmeto.com`. `vercel.json` rewrites `/api` and `/auth` to `https://api.mygourmeto.com`. Remote: `https://github.com/Hector-Cardez/RESTAURANT_APP.git`. Latest local commit `5ebd091`, 26 March 2026, message `efficient`. |
| Shortcut only | `/Users/hector_cardez/Applications/Chrome Apps.localized/My Gourmeto.app` opens `https://www.mygourmeto.com/`. It is not source. |
| Client | Create React App (`react-scripts`), React 19, React Router 6, styled-components, Google OAuth client. Map libraries present together: `@react-google-maps/api`, `mapbox-gl`, `maplibre-gl`. |
| Server | Express 5, `mongodb` 4, `jsonwebtoken`, `google-auth-library`, cookie-parser. `server/index.js` is 255 lines and mounts auth, restaurants, comments, favourites, friends, lists, and dinner plans. |
| Auth | Google authorization-code and popup ID-token login. The server then signs its own JWT (`userId` only) into cookie `app_token` for 30 days in production and 7 days in development. Production cookie is `Secure`, `HttpOnly`, `SameSite=None`, `Domain=.mygourmeto.com`. |
| Deploy notes in source | Vercel for the web app, separate API host. Credentialed CORS allowlist includes localhost and the MyGourmeto origins. |
| Tests | No application test files found outside `node_modules`. |

Problems worth remembering:

- The product discovers restaurants. It does not book them. A map is not a booking engine.
- A self-signed long-lived JWT cannot be revoked without extra machinery, and it was the session.
- Split web and API origins forced `SameSite=None` and a parent-domain cookie. One public origin avoids that class of cookie policy.
- Route registration is centralized, while domain rules are spread across many small route files. The new server should keep a feature's rules next to that feature, and keep cross-module access on service functions.
- Several map clients in one package is dependency weight without a product requirement.
- Client, network calls, and server routes are separated more clearly than in Listaca. Keep that separation.
- The database name spelling and the thin README show that names and setup docs need to be deliberate from the first commit.

`/Users/hector_cardez/Desktop/Hector Cardez diseño con raiz` is a different product (React, Vite, Express, JSON catalog, Vercel plus Railway). It was not used as a booking reference.

## What neither project provides

Neither copy has a canonical reservation, tenant-scoped resources, an exclusion constraint, idempotency, a tested permission matrix, or a privacy-request workflow. Those have to be designed here. They are not a refactor of the older code.
