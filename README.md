# MemComic

MemComic is a mobile-first React/TypeScript + Node/Express demonstration for
Walrus Session 7: Prompt Evolution. It shows how persistent Walrus Memory
(MemWal) preserves character canon, versioned story state, and comic scene
continuity across sessions without asking the writer to re-enter character
specifications.

## Features

- Structured or free-form character canon saved to MemWal
- Recall vault with current versus historical memory
- Explicit, non-destructive state versioning with effective scene and
  supersedes metadata
- Scene generation that recalls canon first and displays its memory context
- Continuity report with contradiction versus state-update evidence
- Contest Demo Mode with a 10-step mobile recording flow
- Before/after experiment screen and honest limitations
- Memory activity feed and live MemWal health reporting

## Setup

Set these as Replit Secrets (never in frontend code):

```text
MEMWAL_ACCOUNT_ID
MEMWAL_PRIVATE_KEY
```

Optional:

```text
MEMWAL_SERVER_URL=https://relayer.memory.walrus.xyz
```

Run:

```bash
pnpm install
pnpm --filter @workspace/api-server run dev
pnpm --filter @workspace/memcomic run dev
```

The frontend is served at `/` and the API at `/api`. If the secrets are
missing or MemWal is unavailable, MemComic reports that explicitly and does
not claim a write, recall, count, or health result succeeded.

## Architecture

See [docs/architecture.md](docs/architecture.md), [docs/contest-evidence.md](docs/contest-evidence.md),
and [docs/demo-script.md](docs/demo-script.md).