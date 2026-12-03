# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Electron + React + TypeScript counter/bench app for Bancada (multi-tenant SaaS for repair-shop service orders, "OS"). Offline-first. This repo is one of three siblings under `bancada/` (`../bancada-api` Go API, `../bancada-app` Next.js web, `../docs` requirements PDF and design system). Product language is Portuguese (UI, comments, errors); identifiers are English. Comments cite requirement IDs (RF-*, RN-*, UC-*, ADR-*) defined in `../docs/Bancada — Documento de Requisitos.pdf`.

## Commands

```sh
npm install && cp .env.example .env   # MAIN_VITE_API_URL -> bancada-api (default http://localhost:8080)
npm run dev          # electron-vite with HMR; needs the API up (`make up` in ../bancada-api)
npm run typecheck    # two tsc projects: tsconfig.node.json (main/preload/shared) + tsconfig.web.json (renderer/shared)
npm run lint         # ESLint (src/shared/api-types.ts is ignored);  npm run format  # Prettier
npm test             # vitest run
npx vitest run src/main/numbering.test.ts      # single file
npx vitest run -t "name fragment"              # single test by name
npm run gen:api      # regenerate src/shared/api-types.ts from ../bancada-api/api/openapi.yaml (never hand-edit)
```

`npm run build` runs typecheck first. To get a login, create an account with `POST /v1/auth/signup` on the local API. In dev, `#/dev/componentes` renders the design-system components in both themes.

Vitest has two projects: `node` (`src/main/**` and `src/shared/**` tests) and `renderer` (jsdom, `src/renderer/**`, setup in `src/renderer/src/test/setup.ts`). Main-process tests build on `src/main/test/fakes.ts` (fake `safeStorage` encryptor, temp vault, fake fetch server) and `identity-server.ts` (fake bancada-api identity rules, including refresh-token rotation/revocation), so no Electron or real API is needed.

Path aliases: `@shared/*` (all three processes) and `@renderer/*` (renderer only). Prettier: no semicolons, single quotes, width 110, no trailing commas.

## Architecture

Three processes with a strict boundary:

- **Renderer never does HTTP** and never sees tokens or passwords. It calls `invoke(channel, …)` from `src/renderer/src/lib/bridge.ts` (wraps `window.bancada.invoke`), and the main process answers with `Result<T>` (`{ ok: true, data } | { ok: false, problem }`). `unwrap()` turns a failed `Result` into a `ProblemError` for TanStack Query; `problemDetail()` gives the user-facing message.
- **`src/shared/ipc-contract.ts` is the single source of truth** for channels: `IpcInvokeMap` (typed signatures), `INVOKE_CHANNELS`/`EVENT_CHANNELS` (runtime allowlists used by the preload bridge and `registerIpc`), and `LOCAL_PROBLEMS` (app-generated errors: network, PIN, offline, expired session). Adding a feature means: extend the contract (type map **and** the channel array) → add the handler in `src/main/handlers.ts` (`IpcHandlers` is typed so a missing channel fails typecheck) → implement in a main service → call from the renderer. The preload only forwards allowlisted channels, and `ipc.ts` rejects calls whose sender frame URL isn't the app's own renderer.
- **Main process** (`src/main`) is wired in `index.ts` into `Services` (auth, sessions, connectivity, vault, registry, orders, numbering). Services take their dependencies through constructor/deps objects (see `OrdersDeps`), which is what makes them testable with the fakes above. API calls go through the `openapi-fetch` client in `api/client.ts`, typed by the generated `api-types.ts`.
- **Session (ADR-07).** Access token lives in main-process memory only. Refresh tokens rotate on every use and refresh is single-flight (`api/session.ts`), because the API revokes the whole token family if an old one reappears, so never add a second code path that refreshes. Offline, the session opens from the cached `/v1/me` for up to 7 days since last contact (`auth/offline.ts`).
- **Vault.** Refresh tokens, cached `/me`, PIN hash (scrypt), device and number blocks share one `safeStorage`-encrypted JSON (`userData/cofre.bin`, `store/vault.ts` + `secure-store.ts`). Without an OS keyring (Linux `basic_text`) nothing is persisted and PIN is unavailable.
- **First login** has no device: read `/v1/me`, the user picks branch and computer name, then log in again with the device. The password is held in memory for ≤10 min during that step.
- **OS numbering (RN-04).** `numbering.ts` reserves blocks of 50 via `POST /v1/devices/{id}/number-blocks`, consumes locally, reserves another below 10 remaining; offline with no block it issues a provisional `PROV-…` number.
- **Mocked service orders.** The OS queue, creation and search run on `src/main/mocks/service-orders.ts` (marked `// MOCK:`), although `bancada-api` now has service-order routes. Customers, equipment, types, checklists and number blocks use the real API. Switching to the real API is a per-method change in `src/main/orders.ts`; the mock implements the `ServiceOrder` type in `src/shared/domain.ts`. Serial `CNB1K23456` has an active warranty in the mock (UC-01 2b).
- **Sync-ready ids (ADR-03).** The client generates UUIDv7 ids (`src/shared/ids.ts`); re-posting the same `id` to the API returns the existing row, and `OrdersService.create` mirrors that idempotency.

Renderer (`src/renderer/src`): hash router (React Router v7, `app/router.tsx`, `RequireSession`/`SignedOutOnly` guards), TanStack Query for data, feature folders under `features/` (`auth`, `shell`, `queue`, `open-os`). `ds/` re-implements the design-system components (same API as the DS `components/index.d.ts`) in TSX + Tailwind v4 mapped onto the tokens. `styles/tokens.css` is a copy of `../docs/Bancada design system/tokens.css`: do not hand-edit it, and use token-mapped Tailwind classes rather than raw colors.

## Working rules (from the workspace CLAUDE.md)

- This task area must **not change the API**. Where an endpoint is missing, use a typed contract plus a clearly marked `// MOCK:`.
- Ask before architecture decisions not settled by the requirements PDF, design system, or an approved plan; state small conventional defaults instead of asking.
- Commit and push each finished milestone on the feature branch (never `main`), then continue to the next planned milestone.
- Use the `frontend-design` plugin for UI work.
