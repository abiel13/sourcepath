# Senior engineering release review

## Findings

- **Fixed: standalone retrieval accepted a caller-selected project.** The previous check applied only when the launcher set a project root. Inspection now requires a configured existing directory, a matching resolved path and an accepted loopback Host. The new API test verifies rejection before the indexer is called. Standalone contributors must configure the root explicitly.
- **Watch: retrieval repeatedly enumerates and chunks the project.** Embedding reuse avoids re-encoding unchanged chunks, but the JSON cache has no eviction and contains source text. The thread lock and atomic rename cover one worker. Treat multi-worker use and large projects as outside the tested scope.
- **Watch: browser instrumentation depends on supported call shapes.** The submit wrapper restores its temporary synchronous context in a finally block. Supported await wrappers re-enter context through a WeakMap keyed by the submit event. The server uses AsyncLocalStorage. Generic continuations and unsupported call forms can be absent from traces. The browser fetch wrapper also parses candidate URLs before delegating, which can change error timing for malformed mutation URLs. Keep this edge case in the release review.
- **Watch: the inspector route owns protocol handling and presentation state.** The route aborts stale retrieval requests and rejects stale interaction IDs. Further extraction would be justified when state ownership changes or tests expose a regression. The current component boundaries support source, branch and write rendering without a broad refactor.
- **Watch: the Webpack hook and source transforms are version-sensitive.** The adapter inserts a development preloader on supported client and Node server builds. Production and Edge do not receive that loader. The existing suite checks the resulting browser headers and application behavior, which is stronger evidence than checking transformed strings alone.

The package suite exercises a clean independent Next.js application. The Pocket Ledger suite supplies cross-boundary and persistence coverage. API tests stub retrieval to isolate validation and generation behavior. The two-query retrieval comparison is useful as a regression example and has limited statistical coverage.

## Publication boundary

GitHub authenticated as abiel13. Lookup of abiel13/sourcepath returned 404 for the available GitHub connection. npm returned ENEEDAUTH. The original Git history is backed up in a verified local bundle. Its initial commit contains a personal author email, so GitHub publication requires a history strategy approved by the owner. The ID-derived GitHub no-reply address is 97836551+abiel13@users.noreply.github.com, subject to confirmation in account email settings.

The rebuilt local archive is `.cache/alpha-reviewed/sourcepath-local-0.1.0-alpha.1.tgz`, SHA-256 `c2925c7edf4baa8ae5f72b191c46b5fc5522b553f5f674a25a53614c9a83f6b2`. The 72-file scan found no disallowed artifacts, private paths or matching credential patterns. A clean installation passed both npm audits and a real browser trace, ranked retrieval, and an out-of-scope HTTP 403. The browser evidence was reviewed at 1440 × 900 and 820 × 900. The public release and remote CI remain pending.

The repository's `npm run check` passed with 14 instrumentation tests, six frontend tests and 13 backend tests. Browser smoke passed four tests and skipped the opt-in manual case. The separate Pocket Ledger run passed click and retrieval, nested spans, reversed response order, SQLite readback, branch evidence, privacy and production isolation. The workspace npm full and production audits and locked Python audit returned zero findings.
