# RC3 verification

## Scope

`sourcepath-local@0.1.0-rc.3` is a local, private MIT candidate. No package was
published, no repository was pushed or made public, and no paid generation was
used. The tested host was Windows x64 with Node 22.21.1, npm 10.9.4, Python
3.13.2 and uv 0.7.5. Linux CI is configured and remains unverified remotely.

The inspector uses Next.js 16.5.3 with Webpack explicitly selected. Target
support is restricted to the documented Next.js 16.2.6 and 16.5.3 App Router
Webpack development configurations. Turbopack, Edge tracing and production
instrumentation remain outside scope.

## Dependency and distribution review

The inspector and ESLint config use 16.5.3. Next's pinned PostCSS is 8.5.23.
The root PostCSS is 8.5.35. TypeScript ESLint resolves to 8.79.0 with
minimatch 11.0.33 in its parser tree and 3.1.5 elsewhere. Stale overrides
were removed after a clean install and ESLint configuration import succeeded.
The full and production lockfile audits reported zero findings. An independent
archive installation was audited separately with zero findings in both trees.
See the [workspace audit](release/npm-audit-rc3-full.json),
[production audit](release/npm-audit-rc3-production.json) and
[installed runtime audit](release/rc3-installed-audit-runtime.json).

FastAPI 0.170.9, Starlette 1.11.2 and pytest 9.2.0 address the prior Python
advisories. The locked pip-audit 2.9.0 tool found no known vulnerabilities in the 91-package
Windows all-groups export. Other platform-specific wheels need their own audit.
See the [Python audit](release/python-audit-rc3.json).

The archive uses an explicit allowlist and contains the MIT LICENSE and
[third-party notices](../THIRD_PARTY_NOTICES.md). Model weights, caches,
recordings, reference assets, environment files and databases are excluded.
The [license inventory](release/rc3-license-inventory.json) records installed
npm runtime and Python environment metadata. Some Python wheels use license
classifiers or bundled license files instead of SPDX expressions. PyTorch and
Sharp include third-party notices that must be retained when redistributed.
The [archive scan](release/rc3-archive-audit.json) checks its contents and
credential patterns. The repository scan covers tracked and nonignored
untracked files and is not a substitute for review before publication.

The [read-only npm name check](release/rc3-name-check.json) returned E404 for
`sourcepath-local`. This does not reserve the name or guarantee future availability.

## Verification results

The local locked install completed with `npm ci`. The clean ESLint config import
resolved against Next.js 16.5.3. Formatting, ESLint, Ruff, strict TypeScript,
mypy, 14 instrumentation tests, 6 frontend tests and 12 backend tests passed.
The inspector production build passed. Playwright's inspector suite passed
4 tests and skipped the opt-in live Pocket Ledger case. The separate real
Pocket Ledger checks are recorded below.

The Husky check passed valid and invalid commit messages in a disposable Git
repository. The independent archive installation exercised doctor, repeated
setup and removal. Its browser verified a real HTTP 201, correlated route,
span and branch evidence, source navigation, ranked retrieval and a 403 for
an out-of-scope project. See the [browser evidence](release/rc3-browser/installed-candidate-verification.json).
Generation was disabled.

The separate Pocket Ledger run used a disposable database and a copied project.
It verified real click-to-handler and request correlation, nested spans, source
links, retrieved code, branch evidence, and SQLite creation and update. Two
overlapping writes completed in reverse order with separate interaction and
request IDs. A failed write and invalid JSON did not report a confirmed change.
The production build and browser check returned HTTP 201 without trace headers
or the bridge. A forced trace marker was rejected with HTTP 422. The compiled
output was also checked for instrumentation markers. See the
[overlap and branch evidence](release/rc3-branches-overlap-verification.json)
and [production evidence](release/rc3-branches-production-verification.json).

## Engineering changes

Next.js 16 requires explicit Webpack selection. The inspector uses flat ESLint
configuration and a type-only URLPattern declaration for Node 22. The separate
typecheck configuration selects the active Next generated types without loading
both development and production declarations. Next's production build also
checks its generated route validators. New setup files disable Next 16.5.3's
automatic agent-file generation. Existing configurations remain owner-managed.

Concurrent inspections exposed a cache-write race during the first clean
browser run. The local single-worker service now serializes model initialization
and cache updates and replaces the cache file atomically. The model, ranking
and chunking algorithms are unchanged. Cache tests exercise concurrent writes
and a failed replacement. Model initialization is deferred until a cache miss.

The click bridge now establishes its trusted parent origin again after iframe
navigation. This fixes correlation for keyboard form submission after navigation
while retaining sender and origin checks. Tests cover the handshake and submit
behavior.

## Reproduce the local checks

```powershell
npm ci
uv sync --locked --project services/retrieval --group audit
npm run check
npm run smoke -w @sourcepath/inspector
node scripts/pack-release.mjs
pwsh -NoProfile -File scripts/verify-rc3-install.ps1
pwsh -NoProfile -File scripts/verify-rc3-ledger.ps1 -LedgerProject ../pocketLedger
```

The last two commands require the documented local Chrome, Python/uv and model
caches. The Pocket Ledger check also requires its dependencies and `rg`.
Run `npm ci` first to populate the npm cache used by the offline install.
The install check queries the npm registry for current audit data. Set
`SOURCEPATH_CHROMIUM_PATH` if Chrome is installed elsewhere. No live model
generation is required. The scripts use isolated fixtures and do not publish.

## Final artifact evidence

The [post-pack verification](release/rc3-artifact-verification.json) records the
SHA-256 of the exact archive installed in the independent fixture. This report
and the browser screenshots are local verification artifacts and are excluded
from the package. The [desktop](release/rc3-browser/installed-fixture-branches.png)
and [narrow](release/rc3-browser/installed-fixture-narrow.png) screenshots show
the observed branch panel. Source navigation was checked through its editor
link target. The operating system's editor launch was not retested for RC3.

## Remaining release decisions

Review the final archive hash, evidence and complete repository file list.
Choose the public repository URL and enable private vulnerability reporting.
Verify the Check workflow on a real pull request and validate any additional
platform claims separately. Live Gemini remains unverified and is optional.
Follow the [publication checklist](release-candidate.md) only after approval.
