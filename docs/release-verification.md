# RC2 release candidate verification

This historical report is superseded by the [RC3 verification report](rc3-verification.md).

## Installed archive

`sourcepath-local-0.1.0-rc.2.tgz` was produced with `npm pack` and installed into two independent local notebook fixtures. One fixture was pristine and used the cached npm packages. Its lockfile integrity matches the archive inventory. The other ran the full installed stack after the revised archive replaced RC1. These were Windows x64 checks using Node 22.21.1, npm 10.9.4, Next.js 16.2.6 Webpack, and Python 3.13.2 for retrieval.

```powershell
npm install --offline --save-dev --ignore-scripts --no-audit --no-fund C:/path/to/sourcepath-local-0.1.0-rc.2.tgz
npx --offline --no-install sourcepath doctor
npx --offline --no-install sourcepath setup
npx --offline --no-install sourcepath run
```

The offline npm command needs a populated package cache. A previous clean install fetched an uncached public transitive dependency. Setup and removal repeated successfully. The unsupported fixture was rejected. RC1 revealed a Next.js alias failure when the inspector ran inside `node_modules`. RC2 stages the inspector in a managed cache with links to its installed dependencies. The locked Python setup reused cached model weights and required missing wheels on the first bootstrap. No paid model calls were made.

The independent browser accepted a real note with HTTP 201, correlated its handler, request, route, nested span and branch, and navigated to the correct source location. Ranked source rendered with generation disabled. The scoped API rejected a different project with 403.

The desktop editor verifier opened `src/server/notes.ts` at line 2, column 26 using the location captured from the inspector. This check is separate from the browser demo.

- [Archive inventory](release/package-contents.json)
- [Clean installation and integrity](release/verified-install.json)
- [Installed browser evidence](demo-recording/installed-candidate-verification.json)
- [Desktop editor evidence](demo-recording/installed-fixture-editor.json)
- [Installed branch screenshot](demo-recording/installed-fixture-branches.png)
- [Narrow viewport screenshot](demo-recording/installed-fixture-narrow.png)
- [Design review](../design-plans/sourcepath-release-review.md)

## Behavior and checks

| Check                                             | Result                                                                                                                                                                 |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Branch success, failure and overlapping responses | Real Pocket Ledger 201 and 400. The same try/catch site showed different observations, with distinct owning spans.                                                     |
| Production isolation                              | Pocket Ledger built and started. Real browser mutation returned 201 without the bridge or trace headers. The forced marker request returned 422 without trace headers. |
| Instrumentation unit suite                        | 11 passed, including branch short circuit, concurrent parents, source maps and SQLite result semantics.                                                                |
| Frontend unit suite                               | 6 passed.                                                                                                                                                              |
| Backend contract suite                            | 10 passed offline, including scoped project checks and a stubbed Gemini model override.                                                                                |
| Inspector browser suite                           | 4 passed, one optional live manual-search case skipped.                                                                                                                |
| Production inspector build                        | Passed with Next.js lint and type validation.                                                                                                                          |
| Python Ruff                                       | Existing handwritten retrieval and prompt formatting/import findings remain.                                                                                           |
| Live Gemini                                       | Unverified. The configured model path and failure isolation use offline tests.                                                                                         |

[Branch comparison evidence](demo-recording/branches-overlap-verification.json) · [Production browser evidence](demo-recording/rc-branches-production-verification.json)

The final combined browser regression passed. Requests dispatched A then B and were released to the browser B then A by Playwright. Both persisted inserts retained distinct interaction, request, span and branch IDs. The update persisted on readback. The forced SQLite write failure emitted a failed operation, and the malformed-JSON request emitted no write. The privacy sentinel was absent from seven inspection requests and their trace payloads. [Combined regression evidence](demo-recording/rc-branches-overlap-verification.json)

## Recorded walkthrough

The 78.72-second full demo and 24-second teaser are silent 1920 × 1080 exports. The raw Playwright WebM is 84.72 seconds. The full edit trims connection setup and overlays captions while retaining retrieval and request waits. Representative frames from the raw recording and both MP4 exports were reviewed.

The Add expense click returned HTTP 200 from inspection with the matching chunk at rank 2. Source navigation in the video opens the inspector viewer at the observed handler line. A successful Create expense returned HTTP 201 and a confirmed SQLite insert. The alternate path uses malformed JSON through the browser test harness. Pocket Ledger returned HTTP 400, entered the catch body, and produced no supported write observation. The video shows local evidence mode with external explanations disabled.

- [Full demo](demo-recording/release-candidate-demo.mp4)
- [Teaser](demo-recording/release-candidate-teaser.mp4)
- [Raw browser recording](demo-recording/release-candidate-raw.webm)
- [Closing screenshot](demo-recording/release-candidate-captioned-final.png)
- [Successful write screenshot](demo-recording/release-candidate-teaser-still.png)
- [Recording assertions](demo-recording/release-candidate-demo-verification.json)
- [Playwright recorder](../scripts/record-release-candidate.mjs)

## Before public release

- Choose and apply a license, review distribution rights and get publication approval.
- Decide which platform combinations to claim. Repeat clean installation and shutdown checks on each claimed platform.
- Review current dependency advisories, address known repository quality-gate findings, and verify release checks in CI.
- Verify Gemini with a user-authorized key and model if advertising live explanations. The core product runs without generation.
- Keep supported framework, branch, state and persistence boundaries explicit. The current candidate covers only the documented Next.js Webpack development subset.
