# Contest evidence

## Before / after experiment

The Experiment screen documents the comparison rather than fabricating a
model score:

- **Memoryless baseline:** a scene draft without recalled canon can drift on
  appearance, state, relationships, or timeline.
- **MemComic path:** the API recalls MemWal first, includes the returned
  context in the scene result, and exposes the source label and distances.

## Verified operations

The build verified:

1. `/api/memwal/status` returned `configured: true`, `healthy: true`, and the
   configured relayer URL.
2. A character canon was stored in MemWal and returned by a recall query.
3. A non-destructive state update was stored with an effective scene and
   supersedes metadata.
4. A follow-up recall returned the updated state alongside the historical
   prior state.

The blob IDs and distances shown by the app come from actual MemWal responses.
No fake operation counts or synthetic health values are used. If credentials
are missing or the relayer fails, the app shows an explicit error state.

## Limitations

The current activity feed is process-local and resets when the API restarts;
canon itself remains in Walrus. Continuity checking is a deterministic
evidence-oriented comparison, not a claim of full semantic understanding.
Visual generation is an extension point and is not represented as completed
unless a real generator is connected.