# Architecture

The Next.js inspector owns session-only connection input and presentation. It accepts loopback HTTP URLs and absolute path strings. The iframe is sandboxed with scripts, forms and its own origin enabled for interaction. The inspector rejects its own port and sets frame-ancestor protection. Browser framing restrictions remain in force. Loading an iframe cannot prove that the target rendered successfully, so the open-app fallback is always available.

The FastAPI service exposes GET /health and POST /inspect. The owner's retrieval implementation uses the selected project path and query to return ranked source matches. The inspector validates the response shape at its boundary. CORS permits only the local inspector origins.

Runtime tracing and retrieved context have separate UI labels. The opt-in Webpack adapter instruments supported development code. The bridge reports actual handler entry and trusted form submission, then correlates supported requests with server spans and SQLite operation metadata. Retrieval still ranks static source independently. The explicitly selected fixture is synthetic and cannot establish evidence.

## Acceptance checklist

- [x] Clean locked installs and all local quality checks pass.
- [x] Inspector and API start independently on loopback ports 3100 and 8100.
- [x] Invalid URLs and traversal paths are rejected.
- [x] Manual search renders the owner's actual ranked inspection response.
- [x] An opt-in click adapter and validated message channel work in a browser fixture.
- [x] Fixture is clearly synthetic; real sessions show empty evidence.
- [x] Browser smoke and screenshots cover connection and fixture states.
- [x] Pocket Ledger remains separate and its isolated copy renders in the preview.

See [local verification](verification.md) for results and limitations.

## Nested execution

See [nested execution tracing](nested-tracing.md) for the supported client and Node server transforms, context propagation, and evidence boundaries.

See [observed data changes](data-changes.md) for the development-only Node SQLite adapter, correlation, and limits on what reaches the inspector.

See [branch evidence](branch-evidence.md) for stable source sites, request-specific alternatives, and the difference between unobserved and missing evidence.

## Packaging and local runtime

The CLI checks the target's Next.js version, explicit Webpack script and `src/app` layout. Setup creates a removable config only when none exists. Existing configs require the owner's explicit adapter integration. The launcher starts the target, inspector and optional retrieval service on loopback and scopes retrieval to the selected project. The installed archive contains the inspector source and adapter, with Python dependencies locked by uv.

The single-worker retrieval service initializes BGE on a cache miss. A lock serializes model initialization and cache updates across request threads, and an atomic replacement protects the local cache file. The lock does not provide coordination across multiple service processes. Generation is opt-in and its failure does not remove retrieved matches.
