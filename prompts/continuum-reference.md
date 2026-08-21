# Continuum reference

Continuum is the conceptual model for separating append-only story events from
state that evolves. MemComic keeps both: historical memories remain on Walrus,
while explicit state updates carry an effective scene and superseding pointer
so later recall can explain why the canon changed.