# Sourcepath

Sourcepath is a local developer inspector for Next.js applications. It places your running app beside a source viewer and shows supported execution events, HTTP outcomes, SQLite operations and ranked code matches for an interaction.

## Demo

See the embedded preview, observed execution, ranked source and SQLite evidence
in the 83-second walkthrough.

https://github.com/user-attachments/assets/6a935e11-ce1a-474d-b7df-5d3fd864bdb7

<details>
<summary>Video thumbnail and link</summary>

[![Sourcepath walkthrough](https://raw.githubusercontent.com/abiel13/sourcepath/main/docs/assets/sourcepath-demo.png)](https://github.com/user-attachments/assets/6a935e11-ce1a-474d-b7df-5d3fd864bdb7)

</details>

## Requirements

Install Node 22.21.1, npm 10.9.4, Python 3.13.2 and uv 0.7.5. The verified setup
is Windows x64 with Next.js 16.2.6 or 16.5.3. Targets use the App Router under
`src/app` and an explicit `next dev --webpack` development script. Linux CI has
passed on the project. Linux and macOS end-to-end support remain unverified.

## Quick start

From your application's directory, with its dependencies installed:

```bash
npm install --save-dev sourcepath-local
npx sourcepath doctor
npx sourcepath setup
npx sourcepath run
```

The launcher starts your development app on port 3000, the inspector on 3100 and the local retrieval service on 8100. Open http://127.0.0.1:3100, connect to http://127.0.0.1:3000 and enter the application's absolute directory. Interact with the app inside the preview. The first run may download Python dependencies and BGE model weights.

Setup creates a removable Next.js config when none exists. For an existing config, integrate the Webpack adapter explicitly and run `npx sourcepath run --existing-adapter`. See [architecture](docs/architecture.md) for the adapter contract. Stop with Ctrl+C. Run `npx sourcepath remove` before uninstalling.

## Using the inspector

Click a supported form control, then submit it. Open **Trace** to inspect observed handler and request events and nested spans. Follow a source link to its original location in VS Code. **Related Context** ranks likely relevant code independently of runtime evidence. Data changes show supported SQLite statement outcomes. A confirmed statement does not establish a later transaction commit.

For example, in Pocket Ledger, clicking **Add expense** identifies the button's
handler in `src/components/expense-workspace.tsx`. Submitting the form shows the
observed `POST` route and nested calls, including `createExpense` in
`src/server/expense-service.ts`. The data view reports the SQLite insert outcome.
The source suggestions in **Related Context** remain separate from those events.

## Limits and troubleshooting

- Use Webpack development mode. Turbopack, Edge, production tracing and arbitrary React state tracking are outside the verified scope.
- Supported syntax and request shapes are bounded. Missing events can leave a trace incomplete. Grey branches are unobserved in the selected interaction.
- If a port is occupied, stop its existing listener. If the preview is blocked by framing policy, use **Open app**.
- Retrieval and caching stay local. Optional Gemini explanations send the query and source snippets to the provider when explicitly enabled. Review sensitive code before enabling generation.

## Development

See the [technical reference](docs/architecture.md), [contribution guide](CONTRIBUTING.md) and [security policy](SECURITY.md). Sourcepath is MIT licensed. Third-party terms are listed in [third-party notices](THIRD_PARTY_NOTICES.md).
