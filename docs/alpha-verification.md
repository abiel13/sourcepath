# Alpha verification

This report covers the alpha candidate before the independent release review. See the [senior release review](senior-release-review.md) for the later archive and publication gates.

## Artifact

The independently installed archive is .cache/alpha/sourcepath-local-0.1.0-alpha.1.tgz. Its SHA-256 is 217b59a65fe80aa1b8a1e4a0b64a24566560650274f130e29a45afe33166bce6. It has 71 packaged files and contains the MIT LICENSE and third-party notices. The archive scan found no excluded artifacts, matching credential patterns or private user paths. Its package metadata sets private to false and proposes https://github.com/abiel13/sourcepath. The tarball includes the alpha README and release notes, alongside the retained RC3 verification documentation.

The private RC3 archive still hashes to d9492c71301bfb16bf2875726c656a630150d0c471a437aab05a747fb7c66b52.

## Evidence

- A fresh independent Next.js 16.5.3 fixture installed 122 packages from the exact archive. Doctor, repeat setup and removal, unsupported project rejection, and run passed.
- Cleanup from the overlapping Pocket Ledger verification interrupted the first launch of the corrected archive. The verifier matched the fixture's npm lockfile integrity to the exact tarball and repeated the independent audits, lifecycle and browser checks sequentially. Run the two verifiers sequentially because they share loopback ports and local test cache paths.
- A real browser click and HTTP 201 showed correlated route and span evidence, branch evidence, a source link, ranked local retrieval, and an out-of-scope HTTP 403. Gemini stayed disabled. BGE weights came from the local cache.
- Workspace and installed full and production npm audit results each reported zero findings. The locked Windows Python audit covered 91 packages with zero known findings.
- Formatting, ESLint, Ruff, TypeScript and mypy passed. Instrumentation passed 14 tests, frontend passed 6, and backend passed 12. Browser smoke passed 4 with the opt-in manual case skipped. The separate real Pocket Ledger run passed click and request correlation, nested spans, source-link targeting, SQLite readback, branch evidence, reversed response order, privacy and production isolation. Both production builds passed. The inspector build initially included duplicate development and production declarations. The production rerun passed with development files excluded from discovery.
- Git history contains one initial commit. The filename and common credential-pattern checks found no committed credential or local database/cache artifact. A Windows path match was the generic example. Three historic screenshots were reviewed and show the original scaffold and synthetic data. The historical commit includes an author email. Confirm disclosure before opening the repository.
- The 78.72-second full demo and 24-second teaser were reviewed using representative frames and the capture evidence. The full demo shows an earlier candidate's local install command. Describe the footage as an earlier candidate and use the README for alpha installation.

GitHub Actions has Linux checks and an independent packaged CLI lifecycle check. Remote CI and Linux compatibility remain pending. The archive is verified on Windows x64 only.
