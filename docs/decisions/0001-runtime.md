# Runtime and language

Date: 4 December 2026
Status: accepted on 4 December 2026. The owner chose Node.js 26 Active LTS.

## Context

The engineering baseline recommended Node.js 24 LTS and said Node.js 26 could be evaluated. On 4 December 2026 the Node.js Release schedule lists:

| Line | Status | End of life |
| --- | --- | --- |
| 22 | Maintenance LTS | 30 April 2027 |
| 24 Krypton | Maintenance LTS since 20 October 2026 | 30 April 2028 |
| 26 Lithium | Active LTS since 28 October 2026 | 30 April 2029 |
| 27 | Alpha | not for production |

Source: [nodejs/Release schedule](https://github.com/nodejs/Release), retrieved 4 December 2026. The public releases page agrees that 24 and 26 are LTS and that 18 and 20 are end of life.

This machine's default `node` is v18.20.8, which is end of life. nvm also has 22.14.0. Node.js 24 and 26 are not installed.

Express 5 is the current supported major. The Express support page lists v5.x as ongoing, with a minimum of Node.js 18, support start September 2024. Secondary indexes named 5.3.0, published 9 October 2026, as the newest 5.x release found in this pass. On 31 October 2026 the Express project published fixes for body-parser (CVE-2026-111181, patched in 2.4.0 and 1.20.9) and multer (CVE-2026-113872, patched in 2.5.0), and pointed Brotli request decoding (CVE-2026-111497) at a Node.js upgrade. Those floors must be checked in the lockfile. They were not installed here.

The language constraint is modern JavaScript, ES modules, JSX, and JSDoc with `checkJs` on selected modules. TypeScript source is out of scope.

## Decision

Target Node.js 26 Active LTS. Pin the exact patch in Phase 1 with `engines`, a committed lockfile, and the CI image. Do not use a floating `latest` tag.

If the chosen host cannot run Node.js 26, Node.js 24 Maintenance LTS is the fallback until 30 April 2028, and the host limit is written down. Node.js 22 is not the target. Node.js 18 and 20 are rejected.

Use Express 5 on that Node line. In Phase 1, accept the dependency set only when the resolved `body-parser` is at least 2.4.0 if Express pulls it in, `multer` is absent or at least 2.5.0, and the Node build includes the Brotli fix. The application does not need request-body Brotli. Rejecting `Content-Encoding: br` at the edge is an acceptable additional control.

JavaScript only. ESM in our packages. JSX for the client. JSDoc where a module's invariants are easy to get wrong: money, time, authorization, and SQL boundaries.

## Consequences

Phase 1 starts by installing Node.js 26, not by coding on the default v18 binary. Host images must be checked before any deployment. The October 2026 Express advisory means "Express 5" is not specific enough to install.

## Rejected

- Node.js 24 as the default. It is still supported, but it is already in maintenance, so new work should start on the active LTS line.
- Node.js 27. Alpha.
- TypeScript. The baseline forbids TypeScript source, and a second type system is not required to keep this codebase navigable.
- Staying on the Create React App and CommonJS layouts used by the reference projects.
