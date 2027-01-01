# Sourcepath

Sourcepath is a local-first inspector for understanding an unfamiliar application. Open the running app beside the inspector, use it normally, and follow supported interactions from a click through a request to source. The inspector labels ranked code, observed execution, and branch alternatives separately.

See the [engineering walkthrough](docs/engineering-walkthrough.md) for the architecture, retrieval evaluation, and verification approach.

## Install the local candidate

This version is distributed as an unpublished tarball for local verification. From this checkout, create it with `node scripts/pack-release.mjs`, or use the supplied `sourcepath-local-0.1.0-rc.3.tgz`.

Use Node 22.21.1, npm 10.9.4, Python 3.13.2 and uv 0.7.5. The first retrieval
run may download the BGE Small model. Existing local caches are reused. The
verified platform is Windows x64.

From a supported application's directory, with its dependencies installed:

```powershell
npm install --save-dev C:/path/to/sourcepath-local-0.1.0-rc.3.tgz
npx --no-install sourcepath doctor
npx --no-install sourcepath setup
npx --no-install sourcepath run
```

Open `http://127.0.0.1:3100`. Connect `http://127.0.0.1:3000` and enter the project's absolute directory. Click a supported control or use **Related Context** to search. **Trace** shows evidence attached to the selected interaction. Source links target VS Code. Use `run --traces-only` for evidence without Python initialization.

Setup creates an opt-in `next.config.mjs` only if no Next config exists. It preserves existing configuration and application files. For an existing config, explicitly wrap it with [the Webpack adapter](next-webpack-adapter.mjs) when `SOURCEPATH_INSTRUMENT=1`, using the launcher-provided `SOURCEPATH_ADAPTER_PATH`. Then use `run --existing-adapter`. Next.js 16.5.3 can generate or update `AGENTS.md` during development. For an existing config, review `agentRules: false` and `experimental.agentUpgrade: false` before starting. Next.js may remove its own managed blocks when these options are disabled. The generated Sourcepath config disables these features on 16.5.3. To uninstall, stop the CLI with Ctrl+C, run `npx --no-install sourcepath remove`, then `npm uninstall sourcepath-local`. Removal preserves edited config files.

## Supported scope

| Area      | Candidate scope                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------- |
| Target    | Next.js 16.2.6 or 16.5.3 App Router under `src/app`, explicit `next dev --webpack`, Node 22.21.1                          |
| Browser   | Local application loaded in the inspector frame. Existing labelled click targets and named form submit handlers           |
| Server    | Node route handler declarations and supported top-level functions under `src/server`                                      |
| Branches  | Supported server if statements and try/catch bodies. Grey indicates an alternative unobserved in the selected interaction |
| Writes    | Supported native SQLite statement calls. Explicit transaction commit outcomes remain unknown                              |
| Retrieval | Local TypeScript source, BGE Small, hybrid ranking, uv and Python 3.13.2                                                  |

This tooling uses fixed loopback ports 3000, 3100 and 8100. See the [RC3 verification report](docs/rc3-verification.md) for the actual test matrix. Turbopack, Edge runtime tracing, production instrumentation and arbitrary state tracking are outside the candidate.

## Privacy and optional Gemini

Packaged retrieval is restricted to the project selected when the launcher starts. File candidates resolving outside its root are skipped. The embedding cache stays on the machine and includes source text. The inspector can display project snippets to the local developer. Keep all services on loopback.

Generation starts disabled. Before enabling it, review the project and query for confidential content. Gemini receives the query, ranked source snippets, and available handler and HTTP evidence. Branch and write metadata, raw application payloads, and database values are excluded. Set `GEMINI_API_KEY` in the server environment and optionally set `GEMINI_MODEL`. Enable **Generate explanation with Gemini** in the inspector. Retrieval remains available if generation fails.

## Troubleshooting

- **Port occupied** — stop the service already listening on the reported port. The launcher checks required ports before starting.
- **Unsupported project** — check the installed Next version, `src/app` and explicit Webpack development script. The CLI preserves existing Next config files.
- **Retrieval warming up** — the first run may install locked Python dependencies and download model weights. Existing caches are reused. Use traces-only mode when you only need tracing.
- **Blank preview** — framing policy may block embedding. Use the existing Open app fallback.
- **Missing trace** — check development opt-in, the supported function shapes, and the selected interaction. Unsupported or incomplete observations can leave evidence unavailable.

## Contribute

Run `npm ci` and `uv sync --locked --project services/retrieval` from the checkout. Use `npm run test:instrumentation`, `npm run smoke -w @sourcepath/inspector`, and `npm run build` for the relevant checks. Use disposable fixtures for mutation tests. See [contribution guidance](CONTRIBUTING.md), [security policy](SECURITY.md), and the [architecture](docs/architecture.md).

Sourcepath is available under the [MIT license](LICENSE). The candidate package remains private until the owner approves publication. See the [RC3 verification report](docs/rc3-verification.md) for tested versions, limitations and release steps.

## Alpha demo

The [release notes](docs/alpha-release.md) describe the full local-evidence workflow. The full demo and social teaser show a successful SQLite write and a failed validation path with generation disabled. The full demo uses earlier release-candidate footage. Use the commands below for the alpha.

Both videos are intended for the [alpha release assets](https://github.com/abiel13/sourcepath/releases/tag/v0.1.0-alpha.1) once the release is public.

After publication, install from a supported project's directory with:

```powershell
npm install --save-dev sourcepath-local@alpha
npx --no-install sourcepath doctor
npx --no-install sourcepath setup
npx --no-install sourcepath run
```
