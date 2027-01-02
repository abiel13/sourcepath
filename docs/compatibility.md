# Compatibility

The compatibility candidate uses Node 22.21.1 and npm 10.9.4. The matrix covers
independent fixtures and actual browser events. The preceding published alpha
verified Webpack on Windows with Next.js 16.2.6 and 16.5.3.

Live Codex verification used Windows x64 and a Next.js 16.5.3 Webpack fixture.
It covered ChatGPT sign-in, explicit approval, observed runtime evidence,
filtered retrieved excerpts, and citation navigation to VS Code. macOS and
Linux Codex execution remain unverified. The WSL2 rows below describe the
earlier tracing compatibility candidate.

| OS                      | Target                        | Bundler                     | Candidate browser verification                                         |
| ----------------------- | ----------------------------- | --------------------------- | ---------------------------------------------------------------------- |
| Windows x64             | Next.js 16.5.3 App Router     | Webpack                     | Pass. Click, submit, HTTP, Node routes, nested spans and source links. |
| Windows x64             | Next.js 16.5.3 App Router     | Turbopack                   | Pass. Click, submit, HTTP, Node routes, nested spans and source links. |
| Windows x64             | React 19.2.8 and Vite 7.3.8   | Vite                        | Pass. Click, submit, HTTP, source links, HMR and preview refresh.      |
| Windows x64             | Next.js 16.2.6 App Router     | Webpack and Turbopack       | Browser pass with the same Next.js evidence. Dependency audit failed.  |
| Ubuntu 24.04 x64 (WSL2) | Next.js 16.5.3 App Router     | Webpack and Turbopack       | Pass from Windows Chrome against the Linux app and inspector.          |
| Ubuntu 24.04 x64 (WSL2) | React 19.2.8 and Vite 7.3.8   | Vite                        | Pass from Windows Chrome, including HMR and preview refresh.           |
| macOS                   | Next.js 16.5.3 and Vite 7.3.8 | Webpack, Turbopack and Vite | Untested. No macOS runner available for this checkout.                 |
| Linux and macOS         | Next.js 16.2.6 App Router     | Webpack and Turbopack       | Untested.                                                              |

On Ubuntu, clean locked installs of the final archive, repeated setup and
removal, production builds, and production bundle scans passed for all three
adapters. The original unlocked installs used `prefer-offline` and returned
`ETARGET`. Ubuntu's July 2025 cached Babel metadata omitted `@babel/parser`
8.1.9, which Sourcepath uses, and 7.29.21, which the Vite React fixture uses.
Live registry metadata and tarball endpoints returned both versions, with
integrity values matching the verified fixture lock. The CI fixture install
now requests fresh registry metadata. Sourcepath's dependency versions and
the candidate archive are unchanged.

Lockfile-free installs against the public registry with empty caches failed
on registry requests for Next.js and Vite. npm reported `ETIMEDOUT` for Next.js
and reported `vite@undefined` after the Vite metadata request timed out.
Both installs passed from clean fixture directories with no lockfile when
using a local mirror of public npm metadata and cached package archives. The
mirror refreshed Babel's metadata from the public registry. `sourcepath doctor`
passed in both fixtures. The Next.js fixture resolved Babel parser 8.1.9,
and the Vite fixture resolved 7.29.21 for React tooling alongside 8.1.9
for Sourcepath.

Full and production audits of the locked Next.js and Vite dependencies
reported zero vulnerabilities after a registry
retry. Native Linux Chromium could not finish downloading, so the browser
checks used Windows Chrome over the WSL2 loopback connection. The hosted Linux
CI job remains unrun.

The shared browser transform handles inline arrow click functions and named
submit functions in supported JSX and TSX files under `src`. It correlates
supported same-origin mutation requests under `/api/`. Vite reports browser
request outcomes and has no server-side adapter. Next.js uses the Node adapter
for supported route handlers under `src/app` and functions under `src/server`.

Windows fixture checks covered repeated clicks, an unsupported handler,
overlapping requests that completed in reverse order, original source
locations, preview refresh and evidence without request bodies or query
strings. Production builds and bundle checks passed for Next.js 16.5.3 with
both bundlers and for Vite 7.3.8. SQLite instrumentation remains covered by unit tests.

Use Next.js 16.5.3 for new Sourcepath installs. Its fixture audit reported no
known vulnerabilities. The older 16.2.6 fixture audit reported one critical
and two high findings across Next.js, PostCSS and sharp. See the
[critical Windows advisory](https://github.com/advisories/GHSA-p293-qw3h-jr36).

Use a direct dev script and the target package's default project root and config.
Next.js Pages Router, Vite SSR, Edge and production tracing are outside scope.
