# Contributing

Use Node 22.21.1, npm 10.9.4, Python 3.13.2 and uv 0.7.5. From the repository root run

```bash
npm ci
uv sync --locked --project services/retrieval
npm run check
npm run smoke -w @sourcepath/inspector
```

Install Playwright Chromium with `npm run browser:install -w @sourcepath/inspector` before the smoke suite. Use synthetic fixtures and disposable databases for mutation tests. Run `npm run hooks:check` to verify commit hooks.

For changes to instrumentation, include behavior tests and a production build check. Describe the supported syntax and any gaps in the pull request. Compatibility proposals should include a minimal reproducible fixture. Report vulnerabilities through the private reporting channel in [SECURITY.md](SECURITY.md).
