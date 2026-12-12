# AgendarUnaCita

Mexico-first booking marketplace and business scheduling platform. The product name is provisional and is not a trademark clearance.

The local preview has a Spanish home page, a business page at `/{negocio}`, and its editor at `/{negocio}/admin`. Search does not return a directory yet. Color, photos, and WhatsApp are saved on this computer. Calendar login and automatic mail stay visible and report that they are not connected. There is no database server running.

Run the tests with:

```bash
npm test
```

## Run locally

Requires Node.js 26.14.0 (`nvm use`). Docker is not required for this page.

```bash
npm install
npm test
npm run dev
```

Open http://127.0.0.1:5173/. The API listens on http://127.0.0.1:3000/, and the page proxies `/api`.

## Read first

- [Product scope](docs/product.md)
- [Market notes](docs/research/market.md)
- [Reference projects](docs/research/reference-projects.md)
- [Architecture](docs/architecture.md)
- [Decisions](docs/architecture.md#decisions)
- [Threat model](docs/security.md)
- [Privacy data map](docs/privacy.md)
- [Roadmap](docs/roadmap.md)

## Status on 4 December 2026

The public repository [Hector-Cardez/agendarunacita](https://github.com/Hector-Cardez/agendarunacita) exists, is public, and has no commits (`size` 0, created 2026-12-04T18:09:43Z). This working copy has no commits and no git remote.

The owner accepted the Phase 0 baseline the same day: Node.js 26, PostgreSQL 18 for development and CI, clinical offices in the pilot subject to license review, Supabase Auth as the first server-side email test, and one public origin. These notes are not a commit, a deployment, or permission to collect real customer data. Phase 1 starts only when it is requested.
