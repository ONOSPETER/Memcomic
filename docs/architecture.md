# MemComic architecture

```text
Mobile React/Vite UI
        │ typed React Query hooks
        ▼
Shared Express API (/api)
        │ server-only MemWal client
        ▼
Walrus Memory relayer
https://relayer.memory.walrus.xyz
        │
        ▼
Wallet-owned encrypted, searchable memories
```

The frontend never receives `MEMWAL_ACCOUNT_ID` or `MEMWAL_PRIVATE_KEY`.
The API creates `@mysten-incubation/memwal` with those server secrets and the
`memcomic-canon` namespace. There is no localStorage, mock database, or
hardcoded memory store.

The activity endpoint is an honest in-process observation log for the current
API process. It is not presented as durable history. Durable canon and recall
come only from MemWal.

State changes are additive and non-destructive. A new memory records the
effective scene and the state it supersedes. Recall responses expose current
and historical partitions so a judge can see both the latest truth and the
reason it changed.