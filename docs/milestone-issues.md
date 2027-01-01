# Sourcepath follow-up issues

Milestone 1 is verified with isolated browser overlap, desktop editor source navigation, and a production Pocket Ledger mutation. See the [request tracing acceptance evidence](request-tracing.md#milestone-1-acceptance).

## 2. Capture nested calls and asynchronous branches

Verified for the documented Next.js Webpack subset. The inspector renders a nested timeline with clickable source locations and explicit outcomes. Real Pocket Ledger checks covered reversed completion order, successful body parsing, synchronous service calls, and a rejected save. Unit tests cover concurrent sibling branches. See [nested execution tracing](nested-tracing.md).

## 3. Show redacted data changes

Verified for supported Node SQLite statement calls. Browser acceptance covered persisted insert and update, distinct changes during reversed response delivery, validation before a write, and a rejected statement. The inspector exposes metadata only. Explicit transaction outcomes, other drivers, React state, field diffs, and optional value capture remain outside the verified subset. See [observed data changes](data-changes.md).

## 4. Show statically identified unobserved paths

Verified for instrumented server if statements and try/catch bodies. A real valid save and malformed-request failure reached different paths at the same source location. Reverse-order browser responses preserved distinct owning spans. Unsupported paths and absent evidence do not imply coverage. See the [branch acceptance evidence](demo-recording/branches-overlap-verification.json).

## 5. Package setup and verify compatibility

Verified for the local RC2 archive on Windows x64. Clean installation, repeatable setup and removal, a real independent Next.js Webpack interaction, and scoped retrieval passed. Existing Next configs still require explicit integration. See the [release verification](release-verification.md).

## 6. Prepare a local-first release

Local candidate configuration is implemented. Gemini model selection and scoped API behavior passed offline tests. Live Gemini, additional platforms, public license selection, and publication remain separate gates. See the [release verification](release-verification.md).
