# Observed data changes

Sourcepath observes a narrow SQLite write path in opted-in Next.js Webpack development on Node 22. The AST transform recognizes direct calls shaped like `database.prepare(staticSql).run(...bindings)` inside an instrumented server function. It recognizes single, static `INSERT INTO`, `UPDATE`, and `DELETE FROM` statements with simple table identifiers. The runtime verifies the native SQLite database and statement. It executes the original operation once and returns the original result or throws the original exception.

The existing Node AsyncLocalStorage scope supplies the owning span. Each change has a unique ID and travels in the local response with the existing interaction and request marker. The browser checks that marker before forwarding metadata. The inspector associates the event with the matching request and server span. The Data changes view links the statement call site to the original source.

## What the status means

| Status                      | Evidence                                                                                                                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Confirmed change            | Native SQLite ran the statement in autocommit mode and reported affected rows. This describes the SQLite statement outcome. An update can affect a row even if the submitted values equal the previous values. |
| No rows affected            | Native SQLite returned zero changes in autocommit mode.                                                                                                                                                        |
| Write failed                | The supported write attempt threw before a successful statement result.                                                                                                                                        |
| Commit unknown              | The explicit transaction or driver state did not establish autocommit. The transaction may later commit or roll back.                                                                                          |
| No supported write evidence | The request returned without a usable write event. A request rejected during validation can have no database attempt at all.                                                                                   |

HTTP status and data-change status are independent. Detached work, ORM calls, dynamic SQL, separately stored statements, transactions and their final outcomes, React state, and other drivers are outside this subset. Triggers and cascade effects are outside the reported direct statement result.

## Privacy

Only operation, a static table identifier, original source location, outcome, and opaque trace identifiers cross the trace channel. The collector does not serialize SQL, bind parameters, exception text, rows, values, field diffs, or request and response bodies. It buffers up to five write records per request and sends at most 2048 characters of write evidence. Data changes live in the current inspector interaction and are excluded from inspection requests and LLM context. No value capture is implemented.

## Reproduce

Launch Pocket Ledger with `LEDGER_DB_PATH` set to a fresh `sourcepath-ms3-<id>.sqlite` under the system temporary directory. Start the inspector and optionally the local retrieval service. Set `SOURCEPATH_TEST_LEDGER_DB` to that same disposable path and run `node scripts/verify-request-isolation.mjs --changes` from Sourcepath. The verification reads that fixture directly through SQLite and temporarily installs a rejecting trigger to test the driver failure path. Keep the fixture separate from any existing ledger.

With a second temporary database, run Pocket Ledger's production build on port 3001 and run `node scripts/verify-request-isolation.mjs production --changes`. This checks that ordinary responses and an explicit correlation probe emit no trace headers.

## Verification

- Two real creates returned HTTP 201. Playwright delivered their responses B then A. Each change matched its own request and owning span. Both rows were confirmed by SQLite readback.
- A real edit returned HTTP 200 and the changed field was confirmed by SQLite readback. The fixture value was absent from the write and span headers and all seven inspected local inspection requests. Generation stayed disabled.
- Malformed JSON returned HTTP 400 before a write. A test-only SQLite trigger separately rejected a real insert with HTTP 500. The inspector showed the failed write and SQLite contained no inserted row.
- A production mutation returned HTTP 201 without any Sourcepath runtime or trace headers. The forced-marker probe likewise emitted none. The original Add expense click test still produced the same rank-2 source match.

[Browser demo](demo-recording/data-changes-demo.mp4) · [Create](demo-recording/data-changes-verified.png) · [Update](demo-recording/data-changes-update.png) · [Rejected write](demo-recording/data-changes-failed.png) · [Acceptance evidence](demo-recording/data-changes-overlap-verification.json) · [Production evidence](demo-recording/data-changes-production-verification.json)
