---
name: MemWal SDK bundling
description: Non-obvious dependency requirement when bundling the official MemWal relayer SDK in the Express server.
---

The official `@mysten-incubation/memwal` relayer client imports optional Sui and
Seal modules dynamically, but esbuild still resolves those module specifiers at
bundle time. Keep the official `@mysten/sui` and `@mysten/seal` peer packages
installed in the server package even when using only `MemWal.create()` with the
relayer.

**Why:** Without the peers, the API workflow fails during esbuild before the
server can report a useful MemWal configuration or health error.

**How to apply:** When adding or upgrading MemWal in a bundled Node service,
install its official peers and run the server build before debugging runtime
credentials.