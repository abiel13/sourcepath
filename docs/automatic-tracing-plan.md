# Automatic tracing milestone plan

## Boundary

Support explicit Next.js Webpack development builds with a client-side `src/` tree. Instrument inline JSX `onClick` arrow handlers only. Preserve the owner's Babel parse/traverse/generate approach, retrieval, generation, and embedding cache. No production transform or automatic call-chain claims.

## Integration

1. Detect supported package scripts without side effects. Keep the loader scoped to client `src` TSX/JSX; supply an explicit opt-in adapter in the target Next config.
2. Have the transform add a collision-safe global runtime call at handler entry, preserve expression returns/async behavior, source maps and idempotence; skip unsupported handlers.
3. Use the existing opt-in click bridge to correlate the transformed handler event with the capture-phase click ID. Remove Pocket Ledger's manual markers on the Add expense path.
4. Validate and display bounded automatic trace events in Sourcepath and pass only the active interaction's events to the existing optional generator.
5. Test transform, contracts, browser behavior, retrieval, and generation boundary. Record real browser evidence and document exact limits.

## Execution view

The timeline shows only events actually emitted by transformed handlers, with original source locations, sequence, and navigation to a returned source match when available. It labels retrieved source and generated text separately. An absent trace has an explicit empty state. A single observed handler produces a single node.
