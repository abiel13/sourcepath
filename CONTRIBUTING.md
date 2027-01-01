# Contributing

Use the versions in .nvmrc and .python-version, npm 10.9.4 and uv 0.7.5. Run npm ci and uv sync --locked --project services/retrieval, then npm run check. Install Chromium with npx playwright install chromium and run npm run smoke -w @sourcepath/inspector.

Use conventional commits such as feat(inspector): add source panel. Husky runs lint-staged and commitlint. Keep changes focused and add regression coverage. Discuss architecture changes before expanding the API boundary.

Run `npm audit` and `npm audit --omit=dev` with registry access. For the
locked Python audit, follow the commands in the Check workflow. Run mutation
tests against disposable fixtures and databases. Keep generation disabled in
automated tests. Review [third-party notices](THIRD_PARTY_NOTICES.md) when
changing dependencies or adding assets.

Before making the repository public, configure branch protection to require the Check job, review approvals and resolved conversations. Remote CI must be verified on an actual pull request.

Compatibility proposals should use minimal synthetic fixtures. A platform or bundler can be added to the support matrix after packaged installation, real tracing, source navigation and production isolation are verified. Recommended branch protection requires the Check workflow and one review on the default branch.

When starting retrieval outside the CLI, set `SOURCEPATH_PROJECT_ROOT` to the absolute path of the project you authorize. The API rejects inspection requests when no project is configured.
