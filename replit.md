# MemComic

Mobile-first comic canon tooling that uses Walrus Memory to preserve character
and scene continuity.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server
- `pnpm --filter @workspace/memcomic run dev` — run the mobile-first web app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- Required server secrets: `MEMWAL_ACCOUNT_ID`, `MEMWAL_PRIVATE_KEY`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 with the official `@mysten-incubation/memwal` SDK
- Frontend: React, Vite, TypeScript, React Query, Wouter
- API contract: OpenAPI + Orval-generated React hooks and Zod schemas

## Where things live

- `artifacts/memcomic/src/` — mobile-first React UI and route screens
- `artifacts/api-server/src/memwal/` — server-only MemWal client and service
- `artifacts/api-server/src/routes/memcomic.ts` — canon, scene, continuity, and activity API
- `lib/api-spec/openapi.yaml` — API source of truth
- `prompts/` and `docs/` — evolved prompt, architecture, evidence, and demo guide

## Architecture decisions

- MemWal is the only durable canon store; no localStorage or mock database is used.
- State changes append a new memory with effective-scene and supersedes metadata.
- The activity feed is explicitly process-local observation, not durable history.

## Product

Create character canon, recall it across sessions, generate canon-aware scenes,
version state changes, and inspect continuity evidence.

## Gotchas

- MemWal credentials must remain server-only.
- A successful MemWal response is the only source for operation status, blob IDs,
  distances, and health claims.