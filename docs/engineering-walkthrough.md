# Sourcepath engineering walkthrough

Sourcepath answers two questions. The trace shows which supported events occurred during a selected interaction. Retrieval shows which code is likely relevant to the query. A grey branch is a statically identifiable alternative unobserved in that interaction.

## From click to evidence

The launcher scopes retrieval to the selected project and starts local services. The Next.js Webpack adapter adds development-only markers in supported client and Node server code. The preview bridge checks the iframe source and origin. A click and a supported submit create correlated evidence. The browser carries explicit request context through the supported transformed call sites, and the Node route establishes AsyncLocalStorage context for downstream calls. Span IDs and parent IDs represent nesting. Request and interaction IDs keep overlapping responses separate. The UI can link observed locations back to the original source. Unsupported syntax, missing evidence and incomplete spans limit what the trace can establish.

For SQLite, the instrumentation observes supported statement calls and their outcomes. That evidence alone cannot establish that an explicit transaction later committed. Trace payloads exclude raw values. The package does not instrument production or support arbitrary async callbacks, Edge or Turbopack.

## Retrieval and evaluation

The handwritten Python pipeline indexes TypeScript, chunks text, computes BGE Small embeddings, ranks semantic and keyword candidates, and combines rankings with reciprocal rank fusion. The current ranking also applies a test-file penalty to supported suffixes. The JSON cache maps input text to embeddings. The service serializes first model initialization and cache updates and replaces the cache file atomically. The cache contains source and query text, so keep it local. It is an in-process, single-worker cache with no eviction. A project can outgrow it.

In the recorded two-query Pocket Ledger evaluation, the exact Add expense chunk moved from outside the semantic top five to hybrid rank two on the homepage and from rank four to rank two on the Expenses page. That evaluation is a small comparison on one app. The separate browser fixtures exercise the system end to end on two supported Next.js versions.

## Contributions and verification

The project owner authored the Python retrieval pipeline and used this project to learn applied AI engineering. Agent assistance covered scaffolding, instrumentation and integration work, tests, release packaging, documentation and verification. The record supports those broad roles. It does not establish line-by-line authorship.

Contract tests stub retrieval when testing API behavior. The independent Next.js fixture uses actual packaged code, real browser requests and the cached BGE model. Pocket Ledger runs use disposable SQLite data and verify writes by readback, failure handling and reversed response order. Production checks verify the resulting application behavior and absence of trace output. Live Gemini was disabled.
