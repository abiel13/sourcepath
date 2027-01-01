# Nested execution tracing

The Create expense path enters the named `submit` handler in `expense-form.tsx`, then awaits the `onSave` prop at an observed call site. In Pocket Ledger that prop ultimately calls `save` → `mutate` → `request` in `expense-workspace.tsx`. Sourcepath keeps the existing request marker through this path. The intervening client function definitions are outside this transform and do not appear in the timeline.

The Node route wrapper uses the existing interaction and request marker to establish an AsyncLocalStorage scope for `POST`. Supported top-level function declarations under `src/server/` open a child scope when entered. Async work inherits the immutable parent pointer of its branch across awaits. Siblings have distinct span IDs and share a bounded request event buffer. Pocket Ledger's `handle` remains the parent of `readJson` and `createExpense` even though the body read suspends.

The client uses a WeakMap keyed by the React submit event. The transform passes that event to each supported awaited identifier call, including calls reached after a previous await. Each call retains its own parent in its closure. The existing fetch hook uses a synchronous invocation scope to attach the request marker. No scope remains installed while the invocation is suspended. The returned server batch is checked against the exact request marker before its root is attached to the client span that dispatched it.

The timeline preserves observed entry and completion order. Server events arrive together with the response, so it displays receipt order across runtimes and recorded order within a server batch. A missing completion remains visible as unavailable. Error events contain the outcome only. Source links open the original location in VS Code.

## Boundaries

- Next.js Webpack development, opted in. Server tracing targets Node App Router routes and named declarations under `src/server/`. Edge, production, generators, arbitrary callbacks, and method bodies are outside this subset.
- Client tracing covers direct identifier calls directly under `await` inside statically resolved named submit handlers. The await-site location identifies the invocation. Dynamic prop targets, independent timers, and arbitrary promise continuations have no inferred function location.
- Each request tracks up to 16 server spans. Batches beyond 4096 characters, immutable responses, and failures that prevent delivery can leave server evidence unavailable. Each submit tracks up to eight await sites. No values, exception messages, credentials, or payloads are added. Instrumented async wrappers can add promise scheduling steps.

Run `node scripts/verify-request-isolation.mjs --nested` against the instrumented development target using a disposable `LEDGER_DB_PATH`. It submits real synthetic expenses, holds one real response until the second completes, and checks a rejected save. Use `node scripts/verify-request-isolation.mjs production` against the separate production instance.

## Verification

- Two real browser mutations returned HTTP 201. Playwright held the first genuine response at the browser boundary. The second completed first, and the inspector matched each response and server span batch to its own interaction.
- A separate Playwright fixture substituted malformed JSON in an outgoing request. The real API returned HTTP 400, `readJson` reported an error, and the client await rejected.
- Production Pocket Ledger built with the opt-in flag deliberately set. A normal mutation returned HTTP 201 with no tracing runtime or trace headers, and a forced correlation marker produced no trace response headers.
- The original Add expense flow still captured handler entry and returned the same rank-2 source match. The regression suite passed nine instrumentation tests, six frontend tests, four browser tests with one optional case skipped, and three Pocket Ledger unit tests.
- The [nested trace recording](demo-recording/nested-trace-demo.mp4) shows a successful real save. See the [timeline screenshot](demo-recording/nested-trace-verified.png) and [request evidence](demo-recording/nested-overlap-verification.json).
