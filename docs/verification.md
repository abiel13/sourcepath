# Local verification

## Inspector integration demo

The frontend typecheck, lint and four unit tests passed. Chromium browser smoke tests passed 4/4 with the local API and Pocket Ledger running; one test used an opt-in bridge fixture, and the real Pocket Ledger test used manual search because that app has no bridge installed. The real API returned five matches for `Add expense button opens expense form`; the top match was `src/components/expense-form.tsx`, lines 21–40, score 0.751969456672668. See [real inspect screenshot](screenshots/real-inspect.png). The Python retrieval files and Pocket Ledger were not changed in this integration.

The viewport Chromium capture shows Pocket Ledger beside the first retrieved result card. Playwright also opened its Add expense dialog; this confirms the app was interactive, but the retrieval match does not prove which handler ran. The existing backend placeholder tests are stale relative to the owner's new implementation and were not run as part of the frontend check.

## Original scaffold verification

The scaffold was checked on Windows with Node 22.21.1, npm 10.9.4, Python 3.13.2 and uv 0.7.5.

| Check                | Result                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Clean npm install    | `npm ci --offline` passed using the populated cache and final lockfile                                          |
| Clean Python install | `uv sync --locked --offline` passed in a fresh environment                                                      |
| Formatting and lint  | Prettier, ESLint and Ruff passed                                                                                |
| Types                | TypeScript strict checking and mypy passed                                                                      |
| Unit and API tests   | 2 frontend tests and 6 backend tests passed                                                                     |
| Hooks                | Husky, lint-staged and commitlint accepted a valid commit and rejected an invalid one in a temporary repository |
| Production build     | Next.js build passed                                                                                            |
| Browser smoke        | 2 Playwright tests passed with the locally installed Chromium executable (build 1228)                           |
| Local services       | Sourcepath ran on 3100, its API on 8100, and an isolated Pocket Ledger copy on 3200                             |

The browser check also opened the isolated Pocket Ledger overview in the Sourcepath preview. Its API returned 200. The isolated copy was refreshed with a fix already present in the original Pocket Ledger source after an initial SQLite serialization error. No changes were made to the original project.

The Python test run reported a Starlette/AnyIO deprecation warning. Node reported module type warnings during the TypeScript test run. The matching Playwright browser was not downloaded locally; the smoke run used `SOURCEPATH_CHROMIUM_PATH`. CI is configured to install the browser matching the locked Playwright version. Remote CI has not been run.

## Screenshots

- [Connection screen](screenshots/connection.png)
- [Input validation error](screenshots/validation-error.png)
- [Synthetic source view](screenshots/synthetic-source.png)

The screenshots were captured by the browser smoke test with `SOURCEPATH_SCREENSHOTS=1`. The source view is a labelled synthetic fixture.

## Limits

Runtime capture, source discovery, retrieval and editing remain unimplemented. Frame policies can block embedding, and a frame load event cannot confirm the target rendered. The open-app fallback remains visible. The API validates path strings only and cannot read or write a project.
